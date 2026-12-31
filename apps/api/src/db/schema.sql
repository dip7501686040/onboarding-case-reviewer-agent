-- Database schema. Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS cases (
  id          TEXT PRIMARY KEY,
  data        JSONB NOT NULL,          -- the submitted case (see contracts: NewCase)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS runs (
  id              TEXT PRIMARY KEY,
  case_id         TEXT NOT NULL REFERENCES cases (id),
  mode            TEXT NOT NULL CHECK (mode IN ('APPROVAL_REQUIRED', 'REVIEW_ON_EXCEPTION')),
  status          TEXT NOT NULL CHECK (status IN ('RUNNING', 'PENDING_HUMAN_REVIEW', 'COMPLETED', 'FAILED')),
  recommendation  JSONB,               -- what the AI suggests
  human_decision  JSONB,
  final_action    JSONB,               -- what actually happens
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at     TIMESTAMPTZ
);

-- The case data each run checked, kept because a referred case can be edited.
ALTER TABLE runs ADD COLUMN IF NOT EXISTS case_snapshot JSONB;

CREATE TABLE IF NOT EXISTS agent_results (
  run_id      TEXT NOT NULL REFERENCES runs (id),
  agent       TEXT NOT NULL,
  result      JSONB NOT NULL,          -- success or explicit failure
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, agent)
);

CREATE TABLE IF NOT EXISTS trace_events (
  run_id    TEXT NOT NULL REFERENCES runs (id),
  sequence  INTEGER NOT NULL,
  at        TIMESTAMPTZ NOT NULL,
  type      TEXT NOT NULL,
  agent     TEXT,
  message   TEXT NOT NULL,
  data      JSONB,
  PRIMARY KEY (run_id, sequence)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id       BIGSERIAL PRIMARY KEY,
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor    TEXT NOT NULL,
  action   TEXT NOT NULL,
  case_id  TEXT REFERENCES cases (id),
  run_id   TEXT REFERENCES runs (id),
  details  JSONB
);

-- The audit log is append-only: the database rejects changes to existing rows.
CREATE OR REPLACE FUNCTION reject_audit_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_change();
