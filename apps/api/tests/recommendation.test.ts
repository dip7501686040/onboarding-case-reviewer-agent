import { describe, expect, it } from 'vitest';
import type { AgentResult, Finding, OnboardingCase } from '@ocr/contracts';
import { runDocumentAgent } from '../src/agents/doc-completeness/graph.js';
import { runIdentityAgent } from '../src/agents/identity-consistency/graph.js';
import { runRecommendationAgent } from '../src/agents/recommendation/graph.js';
import { runRiskAgent } from '../src/agents/risk-indicator/graph.js';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel, type MockOptions } from '../src/llm/mock.provider.js';

const deps = (mock: MockOptions = {}) => ({
  llm: { name: 'mock' as const, modelName: 'mock', model: new MockChatModel(mock), timeoutMs: 100 },
  trace: () => {},
  retryDelayMs: 0,
});

const finding = (code: string, severity: Finding['severity']): Finding => ({
  code,
  severity,
  message: code,
});

// The three agents' results, with the given findings coming from the risk agent.
const results = (...findings: Finding[]): AgentResult[] => {
  const base = { status: 'COMPLETED' as const, summary: 's', confidence: 1, findings: [] };
  return [
    { ...base, agent: 'DOCUMENT_COMPLETENESS', missingDocuments: [], expiredDocuments: [] },
    { ...base, agent: 'IDENTITY_CONSISTENCY', nameMatches: true, dateOfBirthMatches: true, addressMatches: true, confidence: 0.7 },
    { ...base, agent: 'RISK_INDICATOR', riskLevel: 'LOW', findings },
  ];
};

const failedRisk: AgentResult = { status: 'FAILED', agent: 'RISK_INDICATOR', error: 'x', attempts: 3 };

async function recommend(input: AgentResult[]) {
  const result = await runRecommendationAgent(input, deps());
  if (result.status === 'FAILED') throw new Error(result.error);
  return result;
}

describe('Recommendation agent: decision rules', () => {
  it.each([
    ['no findings', [], 'APPROVE'],
    ['only low findings', [finding('NAME_VARIATION', 'LOW')], 'APPROVE'],
    ['a medium finding', [finding('ADDRESS_MISMATCH', 'MEDIUM')], 'REFER'],
    ['a high finding', [finding('EXPIRED_ID_DOCUMENT', 'HIGH')], 'REFER'],
    ['a sanctions match', [finding('SANCTIONS_MATCH', 'HIGH')], 'REJECT'],
  ])('%s gives %s', async (_, findings, decision) => {
    expect((await recommend(results(...findings))).decision).toBe(decision);
  });

  it('refers when an agent failed, even with no other findings', async () => {
    const result = await recommend([...results().slice(0, 2), failedRisk]);
    expect(result).toMatchObject({ decision: 'REFER', confidence: 0 });
    expect(result.findings).toMatchObject([{ code: 'AGENT_FAILED', raisedBy: 'RISK_INDICATOR' }]);
  });

  it('refers when a result is missing', async () => {
    const result = await recommend(results().slice(0, 2));
    expect(result).toMatchObject({ decision: 'REFER', confidence: 0 });
    expect(result.findings[0]?.code).toBe('AGENT_MISSING');
  });

  it('never approves with no results at all', async () => {
    expect((await recommend([])).decision).toBe('REFER');
  });

  it('says which agent raised each finding and uses the lowest confidence', async () => {
    const result = await recommend(results(finding('ADVERSE_MEDIA', 'MEDIUM')));
    expect(result.findings[0]?.raisedBy).toBe('RISK_INDICATOR');
    expect(result.confidence).toBe(0.7);
    expect(result.summary).toContain('Rule 3');
  });

  it('returns an explicit failure when the rationale cannot be written', async () => {
    const result = await runRecommendationAgent(results(), deps({ behaviour: 'error' }));
    expect(result).toMatchObject({ status: 'FAILED', agent: 'RECOMMENDATION' });
    expect(result).not.toHaveProperty('decision');
  });
});

describe('the four agents together on the sample cases', () => {
  const samples = loadSampleCases();

  it.each([
    ['approve-low-risk', 'APPROVE'],
    ['approve-name-variation', 'APPROVE'],
    ['refer-address-mismatch', 'REFER'],
    ['refer-missing-document', 'REFER'],
    ['reject-high-risk', 'REJECT'],
  ])('%s gives %s', async (id, decision) => {
    const c: OnboardingCase = {
      ...samples.find((s) => s.id === id)!.data,
      id,
      createdAt: new Date().toISOString(),
    };
    const agent = deps({
      replies: { name_judgement: { verdict: 'SAME_PERSON_VARIATION', reason: 'test' } },
    });
    const collected = await Promise.all([
      runDocumentAgent(c, agent),
      runIdentityAgent(c, agent),
      runRiskAgent(c, agent),
    ]);
    expect((await recommend(collected)).decision).toBe(decision);
  });
});
