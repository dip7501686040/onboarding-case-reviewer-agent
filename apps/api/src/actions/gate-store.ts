// The decision gate's database access. Run it inside a transaction.
import type { Db } from '../db/client.js';
import { AuditRepository } from '../db/repositories/audit.repo.js';
import { CasesRepository } from '../db/repositories/cases.repo.js';
import { RunsRepository } from '../db/repositories/runs.repo.js';
import type { GateStore } from './decision-gate.js';

export function databaseGateStore(db: Db): GateStore {
  const runs = new RunsRepository(db);
  const cases = new CasesRepository(db);
  const audit = new AuditRepository(db);
  return {
    findRun: (runId) => runs.findById(runId),
    findCase: (caseId) => cases.findById(caseId),
    completePendingRun: (runId, decision, action) => runs.completePending(runId, decision, action),
    appendTrace: (runId, type, message) => runs.appendTraceEvent(runId, type, message),
    audit: (entry) => audit.record(entry),
  };
}
