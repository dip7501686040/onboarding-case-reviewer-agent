import {
  TraceEventSchema,
  WorkflowRunSchema,
  type AgentResult,
  type AutonomyMode,
  type FinalAction,
  type HumanDecision,
  type OnboardingCase,
  type TraceEvent,
  type WorkflowRun,
} from '@ocr/contracts';
import type { Db } from '../client.js';

export type RunSummary = Pick<WorkflowRun, 'id' | 'mode' | 'status' | 'startedAt'> & {
  decision: string | null; // what was recommended
  finalAction: FinalAction | null; // what was actually done
  reviewer: string | null; // who decided, if a human did
};

type RunChanges = Partial<
  Pick<WorkflowRun, 'status' | 'recommendation' | 'humanDecision' | 'finalAction' | 'finishedAt'>
>;

const COLUMNS: Record<keyof RunChanges, string> = {
  status: 'status',
  recommendation: 'recommendation',
  humanDecision: 'human_decision',
  finalAction: 'final_action',
  finishedAt: 'finished_at',
};

export class RunsRepository {
  constructor(private readonly db: Db) {}

  async create(
    id: string,
    caseId: string,
    mode: AutonomyMode,
    snapshot: OnboardingCase,
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO runs (id, case_id, mode, status, case_snapshot) VALUES ($1, $2, $3, 'RUNNING', $4)`,
      [id, caseId, mode, snapshot],
    );
  }

  async update(id: string, changes: RunChanges): Promise<void> {
    const keys = Object.keys(changes) as (keyof RunChanges)[];
    if (keys.length === 0) return;
    // Column names come from the fixed list above; values are always parameters.
    const sets = keys.map((key, i) => `${COLUMNS[key]} = $${i + 2}`).join(', ');
    await this.db.query(`UPDATE runs SET ${sets} WHERE id = $1`, [
      id,
      ...keys.map((key) => changes[key]),
    ]);
  }

  async findById(id: string): Promise<WorkflowRun | null> {
    const { rows } = await this.db.query('SELECT * FROM runs WHERE id = $1', [id]);
    const row = rows[0];
    if (!row) return null;
    const results = await this.db.query<{ result: AgentResult }>(
      'SELECT result FROM agent_results WHERE run_id = $1 ORDER BY created_at, agent',
      [id],
    );
    return WorkflowRunSchema.parse({
      id: row.id,
      caseId: row.case_id,
      mode: row.mode,
      status: row.status,
      caseSnapshot: row.case_snapshot,
      results: results.rows.map((r) => r.result),
      recommendation: row.recommendation,
      humanDecision: row.human_decision,
      finalAction: row.final_action,
      startedAt: row.started_at.toISOString(),
      finishedAt: row.finished_at?.toISOString() ?? null,
    });
  }

  /** Completes a run only if it is still waiting, in one statement. */
  async completePending(
    id: string,
    humanDecision: HumanDecision,
    finalAction: FinalAction,
  ): Promise<boolean> {
    const result = await this.db.query(
      `UPDATE runs SET status = 'COMPLETED', human_decision = $2, final_action = $3, finished_at = $4
       WHERE id = $1 AND status = 'PENDING_HUMAN_REVIEW'`,
      [id, humanDecision, finalAction, finalAction.executedAt],
    );
    return result.rowCount === 1;
  }

  /** Marks runs that have been RUNNING for too long as FAILED. */
  async failStale(staleAfterMs: number): Promise<{ id: string; caseId: string }[]> {
    const { rows } = await this.db.query(
      `UPDATE runs SET status = 'FAILED', finished_at = now()
       WHERE status = 'RUNNING' AND started_at < now() - $1 * interval '1 millisecond'
       RETURNING id, case_id`,
      [staleAfterMs],
    );
    return rows.map((row) => ({ id: row.id, caseId: row.case_id }));
  }

  /** Adds an event after the last one of a run. */
  async appendTraceEvent(runId: string, type: TraceEvent['type'], message: string): Promise<void> {
    await this.db.query(
      `INSERT INTO trace_events (run_id, sequence, at, type, message)
       SELECT $1::text, COALESCE(MAX(sequence), -1) + 1, now(), $2::text, $3::text
       FROM trace_events WHERE run_id = $1::text`,
      [runId, type, message],
    );
  }

  async listForCase(caseId: string): Promise<RunSummary[]> {
    const { rows } = await this.db.query(
      `SELECT id, mode, status, started_at, recommendation->>'decision' AS decision, final_action,
              human_decision->>'reviewer' AS reviewer
       FROM runs WHERE case_id = $1 ORDER BY started_at DESC`,
      [caseId],
    );
    return rows.map((row) => ({
      id: row.id,
      mode: row.mode,
      status: row.status,
      startedAt: row.started_at.toISOString(),
      decision: row.decision,
      finalAction: row.final_action,
      reviewer: row.reviewer,
    }));
  }

  async saveAgentResult(runId: string, result: AgentResult): Promise<void> {
    await this.db.query(
      `INSERT INTO agent_results (run_id, agent, result) VALUES ($1, $2, $3)
       ON CONFLICT (run_id, agent) DO UPDATE SET result = EXCLUDED.result`,
      [runId, result.agent, result],
    );
  }

  async addTraceEvent(event: TraceEvent): Promise<void> {
    await this.db.query(
      `INSERT INTO trace_events (run_id, sequence, at, type, agent, message, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        event.runId,
        event.sequence,
        event.at,
        event.type,
        event.agent ?? null,
        event.message,
        event.data ?? null,
      ],
    );
  }

  async listTraceEvents(runId: string): Promise<TraceEvent[]> {
    const { rows } = await this.db.query(
      'SELECT * FROM trace_events WHERE run_id = $1 ORDER BY sequence',
      [runId],
    );
    return rows.map((row) =>
      TraceEventSchema.parse({
        runId: row.run_id,
        sequence: row.sequence,
        at: row.at.toISOString(),
        type: row.type,
        agent: row.agent ?? undefined,
        message: row.message,
        data: row.data ?? undefined,
      }),
    );
  }
}
