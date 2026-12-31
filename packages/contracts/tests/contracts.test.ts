import { describe, expect, it } from 'vitest';
import { AgentResultSchema, NewCaseSchema } from '../src/index.js';

const validCase = {
  profile: {
    fullName: 'Test Person',
    dateOfBirth: '1990-04-12',
    nationality: 'GB',
    email: 'test.person@example.com',
  },
  identity: {
    idType: 'PASSPORT',
    idNumber: 'SYN-000001',
    fullName: 'Test Person',
    dateOfBirth: '1990-04-12',
    expiryDate: '2031-01-01',
  },
  address: { line1: '1 Example Street', city: 'Testville', postcode: 'TE1 1ST', country: 'GB' },
  employment: {
    type: 'EMPLOYED',
    employerName: 'Example Ltd',
    jobTitle: 'Analyst',
    annualIncome: 40000,
  },
  documents: [],
  riskIndicators: {
    politicallyExposed: false,
    sanctionsMatch: false,
    adverseMedia: false,
    highRiskCountry: false,
    expectedMonthlyTurnover: 2500,
  },
};

const riskResult = {
  agent: 'RISK_INDICATOR',
  status: 'COMPLETED',
  summary: 'No risk indicators.',
  confidence: 0.9,
  findings: [],
  riskLevel: 'LOW',
};

describe('case contract', () => {
  it('accepts a complete case, even with no documents yet', () => {
    expect(NewCaseSchema.safeParse(validCase).success).toBe(true);
  });

  it('rejects a case with a badly formed date', () => {
    const bad = { ...validCase, profile: { ...validCase.profile, dateOfBirth: '12/04/1990' } };
    expect(NewCaseSchema.safeParse(bad).success).toBe(false);
  });
});

describe('agent output contract', () => {
  it('accepts a complete result', () => {
    expect(AgentResultSchema.safeParse(riskResult).success).toBe(true);
  });

  it('rejects incomplete output, such as a missing risk level', () => {
    const { riskLevel, ...incomplete } = riskResult;
    expect(AgentResultSchema.safeParse(incomplete).success).toBe(false);
  });

  it('rejects a confidence outside 0 to 1', () => {
    expect(AgentResultSchema.safeParse({ ...riskResult, confidence: 7 }).success).toBe(false);
  });

  it('accepts an explicit failure', () => {
    const failed = { agent: 'RISK_INDICATOR', status: 'FAILED', error: 'Timed out', attempts: 3 };
    expect(AgentResultSchema.safeParse(failed).success).toBe(true);
  });
});
