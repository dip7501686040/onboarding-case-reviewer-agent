import { describe, expect, it } from 'vitest';
import type { OnboardingCase } from '@ocr/contracts';
import { runRiskAgent } from '../src/agents/risk-indicator/graph.js';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel, type MockOptions } from '../src/llm/mock.provider.js';

const samples = loadSampleCases();
const sample = (id: string): OnboardingCase => ({
  ...structuredClone(samples.find((c) => c.id === id)!.data),
  id,
  createdAt: new Date().toISOString(),
});

async function run(onboardingCase: OnboardingCase, mock: MockOptions = {}) {
  const result = await runRiskAgent(onboardingCase, {
    llm: { name: 'mock', modelName: 'mock', model: new MockChatModel(mock), timeoutMs: 100 },
    trace: () => {},
    retryDelayMs: 0,
  });
  if (result.status === 'FAILED') return { result, level: undefined, codes: [] };
  return { result, level: result.riskLevel, codes: result.findings.map((f) => f.code).sort() };
}

// A clean case with some risk indicators switched on.
const withIndicators = (changes: Partial<OnboardingCase['riskIndicators']>) => {
  const c = sample('approve-low-risk');
  Object.assign(c.riskIndicators, changes);
  return c;
};

describe('Risk Indicator agent: rules', () => {
  it.each([
    'approve-low-risk',
    'approve-name-variation',
    'refer-address-mismatch',
    'refer-missing-document',
  ])('%s is low risk', async (id) => {
    expect(await run(sample(id))).toMatchObject({ level: 'LOW', codes: [] });
  });

  it('reports every indicator on the high-risk case', async () => {
    expect(await run(sample('reject-high-risk'))).toMatchObject({
      level: 'HIGH',
      codes: [
        'ADVERSE_MEDIA',
        'HIGH_RISK_COUNTRY',
        'HIGH_RISK_INDUSTRY',
        'POLITICALLY_EXPOSED',
        'SANCTIONS_MATCH',
        'TURNOVER_EXCEEDS_INCOME',
      ],
    });
  });

  it.each([
    ['a sanctions match alone', { sanctionsMatch: true }, 'HIGH'],
    ['one medium finding', { politicallyExposed: true }, 'MEDIUM'],
    ['two medium findings', { politicallyExposed: true, adverseMedia: true }, 'MEDIUM'],
    [
      'three medium findings',
      { politicallyExposed: true, adverseMedia: true, highRiskCountry: true },
      'HIGH',
    ],
  ])('rates %s correctly', async (_, changes, level) => {
    expect((await run(withIndicators(changes))).level).toBe(level);
  });

  it('allows turnover of exactly twice monthly income, but no more', async () => {
    // Income 42000 a year is 3500 a month.
    expect((await run(withIndicators({ expectedMonthlyTurnover: 7000 }))).codes).toEqual([]);
    expect((await run(withIndicators({ expectedMonthlyTurnover: 7001 }))).codes).toEqual([
      'TURNOVER_EXCEEDS_INCOME',
    ]);
  });
});

describe('Risk Indicator agent: failures', () => {
  it('does not duplicate findings when an attempt is retried', async () => {
    const { codes } = await run(withIndicators({ politicallyExposed: true }), {
      behaviour: 'error',
      failures: 1,
    });
    expect(codes).toEqual(['POLITICALLY_EXPOSED']);
  });

  it('returns an explicit failure, not "low risk", when the model keeps failing', async () => {
    const { result } = await run(sample('approve-low-risk'), { behaviour: 'error' });
    expect(result).toMatchObject({ status: 'FAILED', agent: 'RISK_INDICATOR', attempts: 3 });
    expect(result).not.toHaveProperty('riskLevel');
  });
});
