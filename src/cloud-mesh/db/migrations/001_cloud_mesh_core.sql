CREATE SCHEMA IF NOT EXISTS cloud_mesh;

CREATE TABLE IF NOT EXISTS cloud_mesh.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  goal text NOT NULL CHECK (length(goal) BETWEEN 1 AND 4000),
  status text NOT NULL CHECK (status IN (
    'planned', 'awaiting_approval', 'approved', 'queued', 'running',
    'verifying', 'succeeded', 'blocked', 'failed', 'rollback_required',
    'rolled_back', 'cancelled'
  )),
  provider_id text CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  capability_id text CHECK (capability_id IS NULL OR length(capability_id) <= 256),
  approved_at timestamptz,
  source_commit_sha text CHECK (
    source_commit_sha IS NULL OR source_commit_sha ~ '^[0-9a-f]{40}([0-9a-f]{24})?$'
  ),
  failure_code text CHECK (failure_code IS NULL OR length(failure_code) <= 128),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (updated_at >= created_at),
  CHECK (status <> 'approved' OR approved_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS cloud_mesh_tasks_user_updated_idx
  ON cloud_mesh.tasks (user_id, updated_at DESC);

ALTER TABLE cloud_mesh.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.tasks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cloud_mesh_tasks_owner_policy ON cloud_mesh.tasks;
CREATE POLICY cloud_mesh_tasks_owner_policy ON cloud_mesh.tasks
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));

CREATE TABLE IF NOT EXISTS cloud_mesh.task_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES cloud_mesh.tasks(id) ON DELETE CASCADE,
  actor_user_id text NOT NULL CHECK (length(actor_user_id) BETWEEN 1 AND 256),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 128),
  from_status text,
  to_status text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cloud_mesh_task_events_task_created_idx
  ON cloud_mesh.task_events (task_id, created_at ASC);

ALTER TABLE cloud_mesh.task_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.task_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cloud_mesh_task_events_owner_policy ON cloud_mesh.task_events;
CREATE POLICY cloud_mesh_task_events_owner_policy ON cloud_mesh.task_events
  USING (
    EXISTS (
      SELECT 1 FROM cloud_mesh.tasks task
      WHERE task.id = task_id
        AND task.user_id = current_setting('cloud_mesh.user_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM cloud_mesh.tasks task
      WHERE task.id = task_id
        AND task.user_id = current_setting('cloud_mesh.user_id', true)
    )
  );

CREATE TABLE IF NOT EXISTS cloud_mesh.idempotency_records (
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_id text NOT NULL CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  capability_id text NOT NULL CHECK (length(capability_id) BETWEEN 1 AND 256),
  idempotency_key varchar(128) NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  request_hash varchar(128) NOT NULL CHECK (length(request_hash) BETWEEN 1 AND 128),
  status text NOT NULL CHECK (status IN ('in_progress', 'completed', 'failed')),
  result_json jsonb,
  failure_code text CHECK (failure_code IS NULL OR length(failure_code) <= 128),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider_id, capability_id, idempotency_key),
  CHECK (updated_at >= created_at),
  CHECK (
    (status = 'completed' AND result_json IS NOT NULL AND failure_code IS NULL)
    OR (status = 'failed' AND failure_code IS NOT NULL AND result_json IS NULL)
    OR (status = 'in_progress' AND result_json IS NULL AND failure_code IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS cloud_mesh_idempotency_updated_idx
  ON cloud_mesh.idempotency_records (updated_at);

ALTER TABLE cloud_mesh.idempotency_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.idempotency_records FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cloud_mesh_idempotency_owner_policy ON cloud_mesh.idempotency_records;
CREATE POLICY cloud_mesh_idempotency_owner_policy ON cloud_mesh.idempotency_records
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));
