import { describe, expect, it } from 'vitest';
import type { AutonomyMode, OnboardingCase, TraceEvent, WorkflowRun } from '@ocr/contracts';
import { decideByHuman, type GateStore } from '../src/actions/decision-gate.js';
import type { AuditEntry } from '../src/db/repositories/audit.repo.js';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel, type MockOptions } from '../src/llm/mock.provider.js';
import type { ReviewStore } from '../src/orchestrator/review-store.js';
import { createStepLogger } from '../src/orchestrator/step-logger.js';
import { runReview } from '../src/orchestrator/supervisor.js';

const samples = loadSampleCases();
const sample = (id: string): OnboardingCase => ({
  ...structuredClone(samples.find((c) => c.id === id)!.data),
  id,
  createdAt: new Date().toISOString(),
});

const store: ReviewStore = {
  createRun: async () => {},
  updateRun: async () => {},
  saveAgentResult: async () => {},
  addTraceEvent: async () => {},
  audit: async () => {},
};

const review = (
  onboardingCase: OnboardingCase,
  mode: AutonomyMode,
  mock: MockOptions = {},
  onTrace?: (event: TraceEvent) => void,
) =>
  runReview(onboardingCase, mode, {
    llm: { name: 'mock', modelName: 'mock', model: new MockChatModel(mock), timeoutMs: 100 },
    store,
    retryDelayMs: 0,
    onTrace,
  });

const sameName: MockOptions = {
  replies: { name_judgement: { verdict: 'SAME_PERSON_VARIATION', reason: 'test' } },
};

describe('autonomy modes', () => {
  it('waits for a human in APPROVAL_REQUIRED mode, even for a clean case', async () => {
    const outcome = await review(sample('approve-low-risk'), 'APPROVAL_REQUIRED');
    expect(outcome).toMatchObject({ status: 'PENDING_HUMAN_REVIEW', finalAction: null });
  });

  it('completes a clean case automatically in REVIEW_ON_EXCEPTION mode', async () => {
    const outcome = await review(sample('approve-low-risk'), 'REVIEW_ON_EXCEPTION');
    expect(outcome.status).toBe('COMPLETED');
    expect(outcome.finalAction).toMatchObject({
      type: 'ONBOARD_CUSTOMER',
      executedBy: 'AUTONOMY_POLICY',
    });
  });

  it.each([
    ['approve-name-variation', sameName], // approved, but with a LOW finding
    ['refer-address-mismatch', {}],
    ['refer-missing-document', {}],
    ['reject-high-risk', {}], // rejections are never automatic
    ['approve-low-risk', { replies: { risk_summary: { wrong: true } } }], // an agent fails
  ])('sends %s to a human (%#)', async (id, mock) => {
    const outcome = await review(sample(id), 'REVIEW_ON_EXCEPTION', mock);
    expect(outcome).toMatchObject({ status: 'PENDING_HUMAN_REVIEW', finalAction: null });
  });
});

function gate(changes: Partial<WorkflowRun> = {}, caseId = 'refer-address-mismatch') {
  const run = { id: 'r1', caseId, status: 'PENDING_HUMAN_REVIEW', recommendation: null, ...changes };
  const audit: AuditEntry[] = [];
  const trace: string[] = [];
  const gateStore: GateStore = {
    findRun: async () => run as WorkflowRun,
    findCase: async () => sample(caseId),
    completePendingRun: async () => {
      if (run.status !== 'PENDING_HUMAN_REVIEW') return false;
      run.status = 'COMPLETED';
      return true;
    },
    appendTrace: async (_, __, message) => void trace.push(message),
    audit: async (entry) => void audit.push(entry),
  };
  const decide = (decision: string, reviewer = 'Test Reviewer', comment = 'Checked by phone') =>
    decideByHuman(gateStore, { runId: 'r1', decision, reviewer, comment });
  return { decide, audit, trace };
}

describe('decision gate', () => {
  it('records who decided and why, when a case is referred back', async () => {
    const { decide, audit, trace } = gate();
    await expect(decide('REFER')).resolves.toMatchObject({
      type: 'RETURN_FOR_CORRECTION',
      executedBy: 'HUMAN',
    });
    expect(audit[0]).toMatchObject({
      actor: 'Test Reviewer',
      details: { comment: 'Checked by phone' },
    });
    expect(trace.join(' ')).not.toContain('Test Reviewer');
  });

  it('does not let a referral be approved', async () => {
    await expect(gate().decide('APPROVE')).rejects.toThrow('Only REFER or REJECT');
  });

  it('allows one decision only', async () => {
    const { decide } = gate();
    await decide('REJECT');
    await expect(decide('APPROVE')).rejects.toThrow('not waiting');
  });

  it('never approves a sanctions match, but allows rejecting it', async () => {
    const { decide, audit } = gate({}, 'reject-high-risk');
    await expect(decide('APPROVE')).rejects.toThrow('sanctions');
    expect(audit).toHaveLength(0);
    await expect(decide('REJECT')).resolves.toMatchObject({ type: 'DECLINE_APPLICATION' });
  });

  it.each([
    ['MAYBE', 'A', 'b'],
    ['APPROVE', '  ', 'b'],
    ['APPROVE', 'A', ''],
  ])('refuses the decision "%s" by "%s" with comment "%s"', async (decision, reviewer, comment) => {
    await expect(gate().decide(decision, reviewer, comment)).rejects.toThrow('required');
  });

  it('refuses a run that failed', async () => {
    await expect(gate({ status: 'FAILED' }).decide('APPROVE')).rejects.toThrow('FAILED');
  });
});

describe('terminal logs', () => {
  it('show each step without any customer data, even when a model call fails', async () => {
    const onboardingCase = sample('approve-name-variation');
    const lines: string[] = [];
    // The judge replies with customer data in the wrong shape, so its agent fails.
    await review(
      onboardingCase,
      'REVIEW_ON_EXCEPTION',
      { replies: { name_judgement: { verdict: onboardingCase.profile.fullName } } },
      createStepLogger((line) => lines.push(line)),
    );
    const log = lines.join('\n');
    expect(log).toContain('failed after all attempts (invalid_output)');
    const { profile, identity, address, documents } = onboardingCase;
    for (const secret of [
      profile.fullName,
      profile.email,
      profile.dateOfBirth,
      identity.fullName,
      identity.idNumber,
      address.line1,
      address.postcode,
      documents[0]!.fileName,
    ]) {
      expect(log).not.toContain(secret);
    }
  });
});
