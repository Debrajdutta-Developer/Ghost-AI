CREATE TABLE IF NOT EXISTS cloud_mesh.security_gate_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 128),
  repository text NOT NULL CHECK (repository ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'),
  workflow_id bigint NOT NULL CHECK (workflow_id > 0),
  dispatch_ref text NOT NULL CHECK (dispatch_ref ~ '^[A-Za-z0-9_./-]{1,128}$'),
  head_sha text NOT NULL CHECK (head_sha ~ '^[a-f0-9]{40}([a-f0-9]{24})?$'),
  event_name text NOT NULL DEFAULT 'workflow_dispatch' CHECK (event_name = 'workflow_dispatch'),
  dispatch_lock_token uuid,
  dispatch_lock_expires_at timestamptz,
  run_id bigint UNIQUE,
  status text NOT NULL DEFAULT 'dispatching'
    CHECK (status IN ('dispatching', 'dispatch_failed', 'dispatched', 'requested', 'verified', 'failed')),
  conclusion text,
  verification_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  UNIQUE (user_id, idempotency_key)
);

ALTER TABLE cloud_mesh.security_gate_runs
  ADD COLUMN IF NOT EXISTS dispatch_lock_token uuid,
  ADD COLUMN IF NOT EXISTS dispatch_lock_expires_at timestamptz;

CREATE INDEX IF NOT EXISTS security_gate_runs_expected_idx
  ON cloud_mesh.security_gate_runs (repository, workflow_id, head_sha, created_at)
  WHERE status = 'dispatched' AND run_id IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'security_gate_runs_dispatch_lock_pair_check'
      AND conrelid = 'cloud_mesh.security_gate_runs'::regclass
  ) THEN
    ALTER TABLE cloud_mesh.security_gate_runs
      ADD CONSTRAINT security_gate_runs_dispatch_lock_pair_check
      CHECK ((dispatch_lock_token IS NULL) = (dispatch_lock_expires_at IS NULL));
  END IF;
END;
$$;


ALTER TABLE cloud_mesh.security_gate_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS security_gate_runs_owner_policy ON cloud_mesh.security_gate_runs;
CREATE POLICY security_gate_runs_owner_policy ON cloud_mesh.security_gate_runs
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));

DROP FUNCTION IF EXISTS cloud_mesh.bind_security_gate_run(text, bigint, text, bigint);
CREATE FUNCTION cloud_mesh.bind_security_gate_run(
  p_repository text, p_workflow_id bigint, p_head_sha text, p_run_id bigint
)
RETURNS TABLE (
  id uuid, user_id text, repository text, workflow_id bigint, run_id bigint,
  head_sha text, event_name text, status text, dispatch_ref text
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, cloud_mesh
SET row_security = off
AS $$
DECLARE
  candidate uuid;
BEGIN
  IF p_repository !~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'
     OR p_workflow_id <= 0 OR p_run_id <= 0
     OR p_head_sha !~ '^[a-f0-9]{40}([a-f0-9]{24})?$' THEN
    RETURN;
  END IF;
  SELECT runs.id INTO candidate
  FROM cloud_mesh.security_gate_runs AS runs
  WHERE runs.repository = p_repository
    AND runs.workflow_id = p_workflow_id
    AND lower(runs.head_sha) = lower(p_head_sha)
    AND runs.status IN ('dispatched', 'requested')
    AND (runs.run_id IS NULL OR runs.run_id = p_run_id)
  ORDER BY runs.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;
  IF candidate IS NULL THEN RETURN; END IF;
  RETURN QUERY
    UPDATE cloud_mesh.security_gate_runs AS runs
    SET run_id = p_run_id, status = 'requested', updated_at = now()
    WHERE runs.id = candidate
    RETURNING runs.id, runs.user_id, runs.repository, runs.workflow_id,
      runs.run_id, runs.head_sha, runs.event_name, runs.status, runs.dispatch_ref;
END;
$$;

DROP FUNCTION IF EXISTS cloud_mesh.get_security_gate_run_by_id(bigint);
CREATE FUNCTION cloud_mesh.get_security_gate_run_by_id(p_run_id bigint)
RETURNS TABLE (
  id uuid, user_id text, repository text, workflow_id bigint, run_id bigint,
  head_sha text, event_name text, status text, dispatch_ref text
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, cloud_mesh
SET row_security = off
AS $$
  SELECT runs.id, runs.user_id, runs.repository, runs.workflow_id,
    runs.run_id, runs.head_sha, runs.event_name, runs.status, runs.dispatch_ref
  FROM cloud_mesh.security_gate_runs AS runs
  WHERE runs.run_id = p_run_id
  LIMIT 1
$$;

DROP FUNCTION IF EXISTS cloud_mesh.record_security_gate_verification(bigint, boolean, text, text);
CREATE FUNCTION cloud_mesh.record_security_gate_verification(
  p_run_id bigint, p_success boolean, p_conclusion text, p_reason text
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, cloud_mesh
SET row_security = off
AS $$
BEGIN
  UPDATE cloud_mesh.security_gate_runs
  SET status = CASE WHEN p_success THEN 'verified' ELSE 'failed' END,
      conclusion = left(COALESCE(p_conclusion, ''), 64),
      verification_reason = left(COALESCE(p_reason, ''), 128),
      verified_at = now(), updated_at = now()
  WHERE run_id = p_run_id AND status = 'requested';
  RETURN FOUND;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS security_gate_runs_one_unbound_unique_idx
  ON cloud_mesh.security_gate_runs (repository, workflow_id, head_sha)
  WHERE status = 'dispatched' AND run_id IS NULL;
