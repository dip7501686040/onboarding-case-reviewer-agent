import { describe, expect, it } from 'vitest';
import type { OnboardingCase } from '@ocr/contracts';
import type { AgentEvent } from '../src/agents/base-agent.js';
import { runDocumentAgent } from '../src/agents/doc-completeness/graph.js';
import { monthsBefore } from '../src/agents/doc-completeness/tools.js';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel, type MockOptions } from '../src/llm/mock.provider.js';

const samples = loadSampleCases();
const sample = (id: string): OnboardingCase => ({
  ...structuredClone(samples.find((c) => c.id === id)!.data),
  id,
  createdAt: new Date().toISOString(),
});

async function run(onboardingCase: OnboardingCase, mock: MockOptions = {}) {
  const events: AgentEvent[] = [];
  const result = await runDocumentAgent(onboardingCase, {
    llm: { name: 'mock', modelName: 'mock', model: new MockChatModel(mock), timeoutMs: 100 },
    trace: (event) => events.push(event),
    retryDelayMs: 0,
  });
  return { result, types: events.map((e) => e.type) };
}

const codes = async (onboardingCase: OnboardingCase) => {
  const { result } = await run(onboardingCase);
  return result.status === 'COMPLETED' ? result.findings.map((f) => f.code) : result;
};

describe('Document Completeness agent: rules', () => {
  it.each([
    ['approve-low-risk', []],
    ['refer-address-mismatch', []],
    ['refer-missing-document', ['MISSING_PROOF_OF_INCOME']],
    ['reject-high-risk', ['EXPIRED_ID_DOCUMENT']],
  ])('%s', async (id, expected) => {
    expect(await codes(sample(id))).toEqual(expected);
  });

  it('requires company registration from a business owner', async () => {
    const c = sample('reject-high-risk');
    c.documents = c.documents.filter((d) => d.type !== 'COMPANY_REGISTRATION');
    expect(await codes(c)).toContain('MISSING_COMPANY_REGISTRATION');
  });

  it('flags an old proof of address', async () => {
    const c = sample('approve-low-risk');
    c.documents.find((d) => d.type === 'PROOF_OF_ADDRESS')!.issueDate = '2020-01-01';
    expect(await codes(c)).toEqual(['OUTDATED_PROOF_OF_ADDRESS']);
  });

  it('counts calendar months, including short months', () => {
    expect(monthsBefore('2026-12-31', 3)).toBe('2026-09-30');
    expect(monthsBefore('2027-02-15', 3)).toBe('2026-11-15');
  });
});

describe('Document Completeness agent: failures', () => {
  const approve = () => sample('approve-low-risk');

  it('retries and recovers', async () => {
    const { result, types } = await run(approve(), { behaviour: 'error', failures: 2 });
    expect(result.status).toBe('COMPLETED');
    expect(types.filter((t) => t === 'AGENT_RETRIED')).toHaveLength(2);
  });

  it.each(['error', 'invalid', 'slow'] as const)(
    'returns an explicit failure when the model is always "%s"',
    async (behaviour) => {
      const { result, types } = await run(approve(), { behaviour });
      expect(result).toMatchObject({ status: 'FAILED', attempts: 3 });
      expect(types.at(-1)).toBe('AGENT_FAILED');
    },
  );
});
