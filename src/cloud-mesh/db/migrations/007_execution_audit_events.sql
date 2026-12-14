CREATE TABLE IF NOT EXISTS cloud_mesh.execution_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_id text NOT NULL CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  capability_id text NOT NULL CHECK (length(capability_id) BETWEEN 1 AND 256),
  idempotency_key varchar(128) NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  phase text NOT NULL CHECK (phase IN ('started', 'succeeded', 'failed')),
  outcome_code varchar(128),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (outcome_code IS NULL OR length(outcome_code) BETWEEN 1 AND 128),
  CHECK ((phase = 'failed' AND outcome_code IS NOT NULL) OR (phase <> 'failed' AND outcome_code IS NULL))
);

CREATE INDEX IF NOT EXISTS cloud_mesh_execution_audit_owner_created_idx
  ON cloud_mesh.execution_audit_events (user_id, created_at DESC);

ALTER TABLE cloud_mesh.execution_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.execution_audit_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cloud_mesh_execution_audit_owner_policy ON cloud_mesh.execution_audit_events;
CREATE POLICY cloud_mesh_execution_audit_owner_policy ON cloud_mesh.execution_audit_events
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));
