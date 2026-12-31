// Calls the real endpoints over HTTP, with the mock model and an in-memory store.
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NewCase, OnboardingCase, TraceEvent, WorkflowRun } from '@ocr/contracts';
import { decideByHuman, type GateStore } from '../src/actions/decision-gate.js';
import { AppModule } from '../src/app.module.js';
import { API_STORE, type ApiStore } from '../src/common/api-store.js';
import { LLM } from '../src/common/core.module.js';
import { loadSampleCases } from '../src/db/sample-cases.js';
import { MockChatModel } from '../src/llm/mock.provider.js';
import { StaleRunsService } from '../src/orchestrator/stale-runs.service.js';

function memoryStore(): ApiStore {
  const cases = new Map<string, OnboardingCase>();
  const runs = new Map<string, WorkflowRun>();
  const trace: TraceEvent[] = [];
  const save = (id: string, data: NewCase) => {
    const saved = { ...data, id, createdAt: new Date().toISOString() };
    cases.set(id, saved);
    return saved;
  };
  for (const { id, data } of loadSampleCases()) save(id, data);

  const gate: GateStore = {
    findRun: async (id) => runs.get(id) ?? null,
    findCase: async (id) => cases.get(id) ?? null,
    completePendingRun: async (id, humanDecision, finalAction) => {
      Object.assign(runs.get(id)!, { status: 'COMPLETED', humanDecision, finalAction });
      return true;
    },
    appendTrace: async () => {},
    audit: async () => {},
  };

  return {
    listCases: async () => [...cases.values()],
    findCase: gate.findCase,
    createCase: async (id, data) => save(id, data),
    updateCase: async (id, data) => save(id, data),
    listRuns: async (caseId) =>
      [...runs.values()]
        .filter((r) => r.caseId === caseId)
        .reverse() // newest first, like the database
        .map(({ id, mode, status, startedAt, finalAction, humanDecision }) => ({
          id,
          mode,
          status,
          startedAt,
          decision: null,
          finalAction,
          reviewer: humanDecision?.reviewer ?? null,
        })),
    findRun: gate.findRun,
    listTrace: async (runId) => trace.filter((e) => e.runId === runId),
    decide: (input) => decideByHuman(gate, input),
    reviewStore: {
      createRun: async (id, caseId, mode, caseSnapshot) => {
        runs.set(id, {
          id,
          caseId,
          mode,
          caseSnapshot,
          status: 'RUNNING',
          results: [],
          recommendation: null,
          humanDecision: null,
          finalAction: null,
          startedAt: new Date().toISOString(),
          finishedAt: null,
        });
      },
      updateRun: async (id, changes) => void Object.assign(runs.get(id)!, changes),
      saveAgentResult: async (id, result) => void runs.get(id)!.results.push(result),
      addTraceEvent: async (event) => void trace.push(event),
      audit: async () => {},
    },
  };
}

// Tests may swap the model, for example for a slow one.
const llm = { name: 'mock' as const, modelName: 'mock', model: new MockChatModel(), timeoutMs: 1000 };

let app: INestApplication;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_STORE)
    .useValue(memoryStore())
    .overrideProvider(LLM)
    .useValue(llm)
    .overrideProvider(StaleRunsService)
    .useValue({})
    .compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

afterAll(() => app.close());

const get = async (path: string) => {
  const res = await fetch(url + path);
  return { status: res.status, body: await res.json() };
};
const post = async (path: string, body: unknown) => {
  const res = await fetch(url + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
/** Reads the whole event stream, which ends when the run closes. */
const readEvents = async (runId: string): Promise<TraceEvent[]> => {
  const text = await (await fetch(`${url}/runs/${runId}/events`)).text();
  return text
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => JSON.parse(line.slice(6)) as TraceEvent);
};
const startRun = async (caseId: string, mode = 'APPROVAL_REQUIRED') => {
  const started = await post(`/cases/${caseId}/runs`, { mode });
  const events = await readEvents(started.body.runId);
  return { started, events, runId: started.body.runId as string };
};

describe('request logs', () => {
  it('record each call and decision, without names or comments', async () => {
    const { runId } = await startRun('refer-address-mismatch');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const body = { decision: 'REFER', reviewer: 'Secret Name', comment: 'Secret comment' };
      await post(`/runs/${runId}/decision?note=secret-query`, body);
      await post(`/runs/${runId}/decision`, body);
      await get('/cases');
      await new Promise((resolve) => setTimeout(resolve, 50)); // lines are written on close
      const lines = log.mock.calls.flat().join('\n');
      expect(lines).toContain('decision recorded, action RETURN_FOR_CORRECTION');
      expect(lines).toContain('decision refused');
      expect(lines).toContain(`POST /runs/${runId}/decision → 200`);
      expect(lines).toContain(`POST /runs/${runId}/decision → 409`);
      expect(lines).toContain('GET /cases → 200');
      expect(lines).not.toMatch(/secret/i);
    } finally {
      log.mockRestore();
    }
  });
});

describe('cases', () => {
  it('lists and returns cases', async () => {
    expect((await get('/cases')).body).toHaveLength(5);
    const one = await get('/cases/approve-low-risk');
    expect(one.body).toMatchObject({ id: 'approve-low-risk', runs: [] });
    expect((await get('/cases/nothing')).status).toBe(404);
  });

  it('creates a case with its own id, ignoring one sent by the client', async () => {
    const data = loadSampleCases()[0]!.data;
    const created = await post('/cases', { ...data, id: 'chosen-by-client' });
    expect(created.status).toBe(201);
    expect(created.body.id).not.toBe('chosen-by-client');
  });

  it('names the wrong fields of an invalid case', async () => {
    const data = loadSampleCases()[0]!.data;
    const bad = await post('/cases', { ...data, profile: { ...data.profile, email: 'nope' } });
    expect(bad.status).toBe(400);
    expect(bad.body.errors).toMatchObject([{ field: 'profile.email' }]);
  });
});

describe('reviews', () => {
  it('runs a review, streams its trace and saves the result', async () => {
    const { started, events, runId } = await startRun('refer-address-mismatch');
    expect(started.status).toBe(202);
    expect(events[0]?.type).toBe('RUN_STARTED');
    expect(events.at(-1)?.type).toBe('RUN_COMPLETED');
    expect(events.map((e) => e.sequence)).toEqual(events.map((_, i) => i));

    const run = await get(`/runs/${runId}`);
    expect(run.body).toMatchObject({
      status: 'PENDING_HUMAN_REVIEW',
      recommendation: { decision: 'REFER' },
    });
    expect(run.body.results).toHaveLength(4);
    // A finished run replays its saved trace.
    expect(await readEvents(runId)).toEqual(events);
  });

  it('accepts one human decision, then refuses another', async () => {
    const { runId } = await startRun('refer-missing-document');
    const body = { decision: 'REFER', reviewer: 'Tester', comment: 'Payslip needed' };
    const first = await post(`/runs/${runId}/decision`, body);
    expect(first).toMatchObject({ status: 200, body: { type: 'RETURN_FOR_CORRECTION' } });
    expect((await post(`/runs/${runId}/decision`, body)).status).toBe(409);
  });

  it('reviews a referred case again, and closes it once rejected', async () => {
    const status = async () => (await get('/cases/refer-missing-document')).body.status;
    const start = () => post('/cases/refer-missing-document/runs', { mode: 'APPROVAL_REQUIRED' });
    expect(await status()).toBe('REFERRED');

    const { started, runId } = await startRun('refer-missing-document');
    expect(started.status).toBe(202);
    expect(await status()).toBe('AWAITING_DECISION');
    expect((await start()).status).toBe(409);

    const body = { decision: 'REJECT', reviewer: 'Tester', comment: 'No payslip' };
    expect((await post(`/runs/${runId}/decision`, body)).status).toBe(200);
    expect(await status()).toBe('REJECTED');
    expect((await start()).status).toBe(409);
  });

  it('refuses to approve a sanctions match, and a decision without a comment', async () => {
    const { runId } = await startRun('reject-high-risk');
    const decision = (changes: object) =>
      post(`/runs/${runId}/decision`, {
        decision: 'APPROVE',
        reviewer: 'Tester',
        comment: 'x',
        ...changes,
      });
    expect(await decision({})).toMatchObject({ status: 409 });
    expect(await decision({ comment: '' })).toMatchObject({ status: 400 });
  });

  it('allows only one running review of a case, and streams it while it runs', async () => {
    // A silent model keeps the first review running while the second request arrives.
    Object.assign(llm, { model: new MockChatModel({ behaviour: 'slow' }), timeoutMs: 100 });
    try {
      const start = () => post('/cases/approve-low-risk/runs', { mode: 'APPROVAL_REQUIRED' });
      const first = await start();
      expect(first.status).toBe(202);
      expect((await start()).status).toBe(409);

      const events = await readEvents(first.body.runId);
      expect(events.map((e) => e.type)).toContain('AGENT_RETRIED');
      expect(events.at(-1)?.type).toBe('RUN_COMPLETED');
    } finally {
      Object.assign(llm, { model: new MockChatModel(), timeoutMs: 1000 });
    }
  }, 20_000);

  it('rejects an unknown mode, case or run', async () => {
    expect((await post('/cases/approve-low-risk/runs', { mode: 'AUTO' })).status).toBe(400);
    expect((await post('/cases/nothing/runs', { mode: 'APPROVAL_REQUIRED' })).status).toBe(404);
    expect((await get('/runs/nothing')).status).toBe(404);
    expect((await fetch(`${url}/runs/nothing/events`)).status).toBe(404);
  });
});

describe('correcting a referred case', () => {
  const put = async (caseId: string, body: unknown) => {
    const res = await fetch(`${url}/cases/${caseId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.status;
  };

  it('is approved after the fix, while the first review keeps the old data', async () => {
    const data = loadSampleCases().find((c) => c.id === 'refer-address-mismatch')!.data;
    const fixed = {
      ...data,
      documents: data.documents.map((d) =>
        d.addressOnDocument ? { ...d, addressOnDocument: data.address } : d,
      ),
    };
    const id = (await post('/cases', data)).body.id as string;
    expect(await put(id, fixed)).toBe(409); // not referred yet

    const first = await startRun(id);
    await post(`/runs/${first.runId}/decision`, {
      decision: 'REFER',
      reviewer: 'Tester',
      comment: 'Wrong address proof',
    });
    const cleared = { ...fixed.riskIndicators, politicallyExposed: true };
    expect(await put(id, { ...fixed, riskIndicators: cleared })).toBe(409);
    expect(await put(id, { ...fixed, documents: 'none' })).toBe(400);
    expect(await put(id, fixed)).toBe(200);

    const second = await startRun(id);
    expect((await get(`/runs/${second.runId}`)).body.recommendation.decision).toBe('APPROVE');
    const old = (await get(`/runs/${first.runId}`)).body;
    expect(old.caseSnapshot.documents).toEqual(data.documents);
  });
});
