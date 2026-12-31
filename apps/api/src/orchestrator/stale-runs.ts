// Runs left RUNNING by a crash would stay that way for ever. This marks them FAILED.
import type { Db } from '../db/client.js';
import { AuditRepository } from '../db/repositories/audit.repo.js';
import { RunsRepository } from '../db/repositories/runs.repo.js';
import { RUN_TIMEOUT_MS } from './supervisor.js';

// Longer than the run time limit, so a run that is still working is never touched.
export const STALE_AFTER_MS = RUN_TIMEOUT_MS + 60_000;

const REASON = 'The run did not finish, probably because the process stopped';

/** Returns the ids of the runs it marked. Run it inside a transaction. */
export async function failStaleRuns(db: Db, staleAfterMs = STALE_AFTER_MS): Promise<string[]> {
  const runs = new RunsRepository(db);
  const audit = new AuditRepository(db);
  const stale = await runs.failStale(staleAfterMs);
  for (const { id, caseId } of stale) {
    await runs.appendTraceEvent(id, 'RUN_COMPLETED', `Run failed: ${REASON}`);
    await audit.record({
      actor: 'cleanup',
      action: 'RUN_FAILED',
      caseId,
      runId: id,
      details: { reason: REASON },
    });
  }
  return stale.map((run) => run.id);
}
