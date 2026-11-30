-- GHOST AI human approval storage. Apply with a restricted schema-owner identity.
-- Pre-create ghost_approval_runtime as a NOLOGIN group role through DBA role management.

CREATE TABLE IF NOT EXISTS ghost_approval_requests (
  id UUID PRIMARY KEY,
  version INTEGER NOT NULL CHECK (version >= 1),
  tenant_id TEXT NOT NULL,
  requester_subject TEXT NOT NULL,
  action TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 120),
  justification TEXT NOT NULL CHECK (length(justification) BETWEEN 1 AND 2000),
  payload_hash CHAR(64) NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','expired','revoked','consumed')),
  policy_version TEXT NOT NULL,
  reviewer_subject TEXT,
  decided_at TIMESTAMPTZ,
  decision_reason TEXT,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > created_at),
  CHECK (status <> 'pending' OR (reviewer_subject IS NULL AND decided_at IS NULL)),
  CHECK (status <> 'consumed' OR consumed_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ghost_approval_requests_tenant_status_idx
  ON ghost_approval_requests (tenant_id, status, expires_at);

CREATE TABLE IF NOT EXISTS ghost_approval_audit_events (
  sequence_id BIGSERIAL PRIMARY KEY,
  event_id UUID NOT NULL UNIQUE,
  occurred_at TIMESTAMPTZ NOT NULL,
  request_id UUID NOT NULL REFERENCES ghost_approval_requests(id),
  tenant_id TEXT NOT NULL,
  actor_subject TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('requested','approved','rejected','expired','revoked','consumed')),
  request_version INTEGER NOT NULL CHECK (request_version >= 1),
  payload_hash CHAR(64) NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  previous_hash TEXT NOT NULL,
  event_hash CHAR(64) NOT NULL CHECK (event_hash ~ '^[0-9a-f]{64}$'),
  UNIQUE (request_id, request_version)
);

CREATE INDEX IF NOT EXISTS ghost_approval_audit_tenant_sequence_idx
  ON ghost_approval_audit_events (tenant_id, sequence_id);

CREATE OR REPLACE FUNCTION ghost_reject_audit_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ghost_approval_audit_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS ghost_approval_audit_no_update ON ghost_approval_audit_events;
CREATE TRIGGER ghost_approval_audit_no_update
  BEFORE UPDATE OR DELETE ON ghost_approval_audit_events
  FOR EACH ROW EXECUTE FUNCTION ghost_reject_audit_mutation();

DROP TRIGGER IF EXISTS ghost_approval_audit_no_truncate ON ghost_approval_audit_events;
CREATE TRIGGER ghost_approval_audit_no_truncate
  BEFORE TRUNCATE ON ghost_approval_audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION ghost_reject_audit_mutation();

-- Pre-create ghost_approval_runtime as a NOLOGIN group role using DBA-controlled
-- role management. This migration intentionally does not create users/passwords.
REVOKE ALL ON TABLE ghost_approval_requests FROM PUBLIC;
REVOKE ALL ON TABLE ghost_approval_audit_events FROM PUBLIC;
REVOKE ALL ON SEQUENCE ghost_approval_audit_events_sequence_id_seq FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON TABLE ghost_approval_requests TO ghost_approval_runtime;
GRANT SELECT, INSERT ON TABLE ghost_approval_audit_events TO ghost_approval_runtime;
GRANT USAGE, SELECT ON SEQUENCE ghost_approval_audit_events_sequence_id_seq TO ghost_approval_runtime;

-- No runtime DELETE, TRUNCATE, ownership, trigger-management, or DDL privileges.
-- Owners/superusers can still alter triggers; external chain anchoring remains required.
