import type { Db } from '../client.js';

export interface AuditEntry {
  actor: string; // who: 'seed', 'AUTONOMY_POLICY', or a reviewer's name
  action: string; // what, e.g. CASE_CREATED
  caseId?: string;
  runId?: string;
  details?: Record<string, unknown>;
}

/** Only insert and read: the database rejects updates and deletes. */
export class AuditRepository {
  constructor(private readonly db: Db) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.db.query(
      'INSERT INTO audit_log (actor, action, case_id, run_id, details) VALUES ($1, $2, $3, $4, $5)',
      [entry.actor, entry.action, entry.caseId ?? null, entry.runId ?? null, entry.details ?? null],
    );
  }

  async listForCase(caseId: string): Promise<(AuditEntry & { at: string })[]> {
    const { rows } = await this.db.query('SELECT * FROM audit_log WHERE case_id = $1 ORDER BY id', [
      caseId,
    ]);
    return rows.map((row) => ({
      at: row.at.toISOString(),
      actor: row.actor,
      action: row.action,
      caseId: row.case_id,
      runId: row.run_id ?? undefined,
      details: row.details ?? undefined,
    }));
  }
}
