import { describe, expect, it } from 'vitest';
import type { AgentResult, OnboardingCase, TraceEvent, WorkflowRun } from '@ocr/contracts';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel, type MockOptions } from '../src/llm/mock.provider.js';
import type { ReviewStore } from '../src/orchestrator/review-store.js';
import { runReview } from '../src/orchestrator/supervisor.js';

const samples = loadSampleCases();
const sample = (id: string): OnboardingCase => ({
  ...samples.find((c) => c.id === id)!.data,
  id,
  createdAt: new Date().toISOString(),
});

function memoryStore(overrides: Partial<ReviewStore> = {}) {
  const saved = {
    results: [] as AgentResult[],
    trace: [] as TraceEvent[],
    run: {} as Partial<WorkflowRun>,
    audit: [] as string[],
  };
  const store: ReviewStore = {
    createRun: async () => {},
    updateRun: async (_, changes) => void Object.assign(saved.run, changes),
    saveAgentResult: async (_, result) => void saved.results.push(result),
    addTraceEvent: async (event) => void saved.trace.push(event),
    audit: async (entry) => void saved.audit.push(entry.action),
    ...overrides,
  };
  return { store, saved };
}

async function review(
  caseId: string,
  mock: MockOptions = {},
  options: { store?: Partial<ReviewStore>; runTimeoutMs?: number } = {},
) {
  const { store, saved } = memoryStore(options.store);
  const outcome = await runReview(sample(caseId), 'APPROVAL_REQUIRED', {
    llm: { name: 'mock', modelName: 'mock', model: new MockChatModel(mock), timeoutMs: 100 },
    store,
    retryDelayMs: 0,
    runTimeoutMs: options.runTimeoutMs,
  });
  return { outcome, saved };
}

// A reply that does not match the schema makes just that one agent fail.
const broken = (name: string): MockOptions => ({ replies: { [name]: { wrong: true } } });

describe('supervisor', () => {
  it('runs all four agents, saves everything and waits for a human', async () => {
    const { outcome, saved } = await review('approve-low-risk');
    expect(outcome).toMatchObject({ status: 'PENDING_HUMAN_REVIEW' });
    expect(outcome.recommendation?.decision).toBe('APPROVE');
    expect(saved.results).toHaveLength(4);
    expect(saved.run).toMatchObject({ status: 'PENDING_HUMAN_REVIEW', finishedAt: null });
    expect(saved.audit).toEqual(['RUN_STARTED', 'RECOMMENDATION_MADE']);
  });

  it('runs the three checks in parallel and recommends only after all of them', async () => {
    const { saved } = await review('approve-low-risk');
    const at = (type: string, agent?: string) =>
      saved.trace.findIndex((e) => e.type === type && (!agent || e.agent === agent));
    const started = saved.trace.filter((e) => e.type === 'AGENT_STARTED');
    expect(saved.trace.indexOf(started[2]!)).toBeLessThan(at('AGENT_COMPLETED'));
    const lastCheck = saved.trace.findLastIndex(
      (e) => e.type === 'AGENT_COMPLETED' && e.agent !== 'RECOMMENDATION',
    );
    expect(at('AGENT_STARTED', 'RECOMMENDATION')).toBeGreaterThan(lastCheck);
    expect(saved.trace.map((e) => e.sequence)).toEqual(saved.trace.map((_, i) => i));
    expect(saved.trace.at(0)?.type).toBe('RUN_STARTED');
    expect(saved.trace.at(-1)?.type).toBe('RUN_COMPLETED');
  });

  it('still refers the case to a human when one checking agent fails', async () => {
    const { outcome, saved } = await review('approve-low-risk', broken('document_summary'));
    expect(outcome.status).toBe('PENDING_HUMAN_REVIEW');
    expect(outcome.recommendation?.decision).toBe('REFER');
    expect(saved.results.find((r) => r.agent === 'DOCUMENT_COMPLETENESS')?.status).toBe('FAILED');
  });

  it('fails the run, with no recommendation, when the recommendation agent fails', async () => {
    const { outcome, saved } = await review(
      'approve-low-risk',
      broken('recommendation_rationale'),
    );
    expect(outcome).toMatchObject({ status: 'FAILED', recommendation: null });
    expect(saved.run.finishedAt).toBeTruthy();
    expect(saved.audit).toContain('RUN_FAILED');
  });

  it('fails the run when a result cannot be saved', async () => {
    const { outcome } = await review('approve-low-risk', {}, {
      store: {
        saveAgentResult: async () => {
          throw new Error('database is down');
        },
      },
    });
    expect(outcome).toMatchObject({ status: 'FAILED', failureReason: 'database is down' });
  });

  it('stops at the time limit and records nothing afterwards', async () => {
    const { outcome, saved } = await review(
      'approve-low-risk',
      { behaviour: 'slow' },
      { runTimeoutMs: 30 },
    );
    expect(outcome.status).toBe('FAILED');
    expect(outcome.failureReason).toContain('time limit');
    const events = saved.trace.length;
    await new Promise((resolve) => setTimeout(resolve, 500)); // let the agents give up
    expect(saved.trace).toHaveLength(events);
    expect(saved.results).toHaveLength(0);
  });
});
