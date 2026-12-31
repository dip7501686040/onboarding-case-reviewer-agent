import { describe, expect, it } from 'vitest';
import type { OnboardingCase } from '@ocr/contracts';
import type { AgentEvent } from '../src/agents/base-agent.js';
import { runIdentityAgent } from '../src/agents/identity-consistency/graph.js';
import { normalise } from '../src/agents/identity-consistency/tools.js';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel, type MockOptions } from '../src/llm/mock.provider.js';

const samples = loadSampleCases();
const sample = (id: string): OnboardingCase => ({
  ...structuredClone(samples.find((c) => c.id === id)!.data),
  id,
  createdAt: new Date().toISOString(),
});

const judges = (verdict: string): MockOptions => ({
  replies: { name_judgement: { verdict, reason: 'test' } },
});

async function run(onboardingCase: OnboardingCase, mock: MockOptions = {}) {
  const events: AgentEvent[] = [];
  const result = await runIdentityAgent(onboardingCase, {
    llm: { name: 'mock', modelName: 'mock', model: new MockChatModel(mock), timeoutMs: 100 },
    trace: (event) => events.push(event),
    retryDelayMs: 0,
  });
  if (result.status === 'FAILED') return { result, codes: [], events };
  return { result, codes: result.findings.map((f) => `${f.code}:${f.severity}`), events };
}

const askedModel = (events: AgentEvent[]) =>
  events.some((e) => e.message === 'llm:judge_name_variation');

describe('Identity Consistency agent: rules', () => {
  it.each([
    ['approve-low-risk', []],
    ['refer-address-mismatch', ['ADDRESS_MISMATCH:MEDIUM']],
    ['refer-missing-document', []],
    ['reject-high-risk', []],
  ])('%s, without asking the model about names', async (id, expected) => {
    const { codes, events } = await run(sample(id));
    expect(codes).toEqual(expected);
    expect(askedModel(events)).toBe(false);
  });

  it('flags a different date of birth', async () => {
    const c = sample('approve-low-risk');
    c.identity.dateOfBirth = '1991-01-01';
    expect((await run(c)).codes).toEqual(['DATE_OF_BIRTH_MISMATCH:HIGH']);
  });

  it('flags a different name on a document', async () => {
    const c = sample('approve-low-risk');
    c.documents[2]!.nameOnDocument = 'Someone Else';
    expect((await run(c)).codes).toEqual(['DOCUMENT_NAME_MISMATCH:MEDIUM']);
  });

  it('says when there is no address to compare with', async () => {
    const c = sample('approve-low-risk');
    c.documents = c.documents.filter((d) => d.type !== 'PROOF_OF_ADDRESS');
    expect((await run(c)).codes).toEqual(['ADDRESS_NOT_VERIFIED:LOW']);
  });

  it('ignores capitals, accents and extra spaces', () => {
    expect(normalise('  Zoë   EXAMPLE ')).toBe(normalise('zoe example'));
  });
});

describe('Identity Consistency agent: the model branch', () => {
  const variation = () => sample('approve-name-variation');

  it('records a low finding when the model sees a variation', async () => {
    const { codes, events, result } = await run(variation(), judges('SAME_PERSON_VARIATION'));
    expect(askedModel(events)).toBe(true);
    expect(codes).toEqual(['NAME_VARIATION:LOW']);
    expect(result).toMatchObject({ nameMatches: false, confidence: 0.7 });
  });

  it('records a high finding when the model is unsure', async () => {
    const { codes } = await run(variation(), judges('DIFFERENT_OR_UNSURE'));
    expect(codes).toEqual(['NAME_MISMATCH:HIGH']);
  });

  it('fails explicitly when the model gives an answer outside the two options', async () => {
    const { result } = await run(variation(), judges('YES_APPROVE'));
    expect(result).toMatchObject({ status: 'FAILED', attempts: 3 });
  });
});
