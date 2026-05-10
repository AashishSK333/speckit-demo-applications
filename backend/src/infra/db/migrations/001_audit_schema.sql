-- Audit schema: append-only event log for GDPR pseudonymised audit trail.
-- Separate schema with REVOKE prevents accidental UPDATE/DELETE from app role.

CREATE SCHEMA IF NOT EXISTS audit;

CREATE TABLE IF NOT EXISTS audit.audit_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type  TEXT        NOT NULL,
  entity_id    UUID        NOT NULL,
  old_state    TEXT,
  new_state    TEXT        NOT NULL,
  actor_token  TEXT        NOT NULL,
  ip_address   INET        NOT NULL,
  trace_id     TEXT        NOT NULL,
  occurred_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON audit.audit_events (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_occurred_at ON audit.audit_events (occurred_at DESC);

-- Prevent the application role from modifying existing audit records.
-- Run this as a superuser after granting INSERT to the app role:
--   GRANT USAGE ON SCHEMA audit TO leave_app;
--   GRANT INSERT ON audit.audit_events TO leave_app;
--   REVOKE UPDATE, DELETE ON audit.audit_events FROM leave_app;
