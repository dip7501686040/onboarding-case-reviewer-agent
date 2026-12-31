// Everything the API reads and writes. Tests replace it with an in-memory version.
import type { FinalAction, NewCase, OnboardingCase, TraceEvent, WorkflowRun } from '@ocr/contracts';
import type pg from 'pg';
import { decideByHuman, type DecisionInput } from '../actions/decision-gate.js';
import { databaseGateStore } from '../actions/gate-store.js';
import { withTransaction } from '../db/client.js';
import { AuditRepository } from '../db/repositories/audit.repo.js';
import { CasesRepository } from '../db/repositories/cases.repo.js';
import { RunsRepository, type RunSummary } from '../db/repositories/runs.repo.js';
import { databaseStore, type ReviewStore } from '../orchestrator/review-store.js';

export const API_STORE = Symbol('API_STORE');

export interface ApiStore {
  listCases(): Promise<OnboardingCase[]>;
  findCase(id: string): Promise<OnboardingCase | null>;
  createCase(id: string, data: NewCase): Promise<OnboardingCase>;
  /** `changed` names the edited sections, for the audit log. */
  updateCase(id: string, data: NewCase, changed: string[]): Promise<OnboardingCase>;
  listRuns(caseId: string): Promise<RunSummary[]>;
  findRun(id: string): Promise<WorkflowRun | null>;
  listTrace(runId: string): Promise<TraceEvent[]>;
  decide(input: DecisionInput): Promise<FinalAction>;
  reviewStore: ReviewStore;
}

export function databaseApiStore(pool: pg.Pool): ApiStore {
  const cases = new CasesRepository(pool);
  const runs = new RunsRepository(pool);
  return {
    listCases: () => cases.list(),
    findCase: (id) => cases.findById(id),
    createCase: (id, data) =>
      // The case and its audit entry are saved together or not at all.
      withTransaction(pool, async (db) => {
        const repo = new CasesRepository(db);
        await repo.create(id, data);
        await new AuditRepository(db).record({ actor: 'api', action: 'CASE_CREATED', caseId: id });
        return (await repo.findById(id))!;
      }),
    updateCase: (id, data, changed) =>
      withTransaction(pool, async (db) => {
        const repo = new CasesRepository(db);
        await repo.update(id, data);
        await new AuditRepository(db).record({
          actor: 'api',
          action: 'CASE_EDITED',
          caseId: id,
          details: { changed },
        });
        return (await repo.findById(id))!;
      }),
    listRuns: (caseId) => runs.listForCase(caseId),
    findRun: (id) => runs.findById(id),
    listTrace: (runId) => runs.listTraceEvents(runId),
    decide: (input) =>
      withTransaction(pool, (db) => decideByHuman(databaseGateStore(db), input)),
    reviewStore: databaseStore(pool),
  };
}
