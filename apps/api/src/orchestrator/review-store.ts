// What the supervisor needs to save. Tests use an in-memory version.
import type {
  AgentResult,
  AutonomyMode,
  OnboardingCase,
  TraceEvent,
  WorkflowRun,
} from '@ocr/contracts';
import type { Db } from '../db/client.js';
import { AuditRepository, type AuditEntry } from '../db/repositories/audit.repo.js';
import { RunsRepository } from '../db/repositories/runs.repo.js';

export interface ReviewStore {
  createRun(id: string, caseId: string, mode: AutonomyMode, snapshot: OnboardingCase): Promise<void>;
  updateRun(id: string, changes: Partial<WorkflowRun>): Promise<void>;
  saveAgentResult(runId: string, result: AgentResult): Promise<void>;
  addTraceEvent(event: TraceEvent): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
}

export function databaseStore(db: Db): ReviewStore {
  const runs = new RunsRepository(db);
  const audit = new AuditRepository(db);
  return {
    createRun: (id, caseId, mode, snapshot) => runs.create(id, caseId, mode, snapshot),
    updateRun: (id, changes) => runs.update(id, changes),
    saveAgentResult: (runId, result) => runs.saveAgentResult(runId, result),
    addTraceEvent: (event) => runs.addTraceEvent(event),
    audit: (entry) => audit.record(entry),
  };
}
