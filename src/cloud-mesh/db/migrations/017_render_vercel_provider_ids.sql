-- Extend the provider allowlist for owner-authorized, read-only Render and Vercel
-- integrations. Existing provider grants and audit data remain unchanged.
ALTER TABLE cloud_mesh.tasks
  DROP CONSTRAINT IF EXISTS tasks_provider_id_check;
ALTER TABLE cloud_mesh.tasks
  ADD CONSTRAINT tasks_provider_id_check
  CHECK (provider_id IS NULL OR provider_id IN (
    'github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'
  ));

ALTER TABLE cloud_mesh.idempotency_records
  DROP CONSTRAINT IF EXISTS idempotency_records_provider_id_check;
ALTER TABLE cloud_mesh.idempotency_records
  ADD CONSTRAINT idempotency_records_provider_id_check
  CHECK (provider_id IN (
    'github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'
  ));

ALTER TABLE cloud_mesh.provider_grants
  DROP CONSTRAINT IF EXISTS provider_grants_provider_id_check;
ALTER TABLE cloud_mesh.provider_grants
  ADD CONSTRAINT provider_grants_provider_id_check
  CHECK (provider_id IN (
    'github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'
  ));

ALTER TABLE cloud_mesh.oauth_pending_states
  DROP CONSTRAINT IF EXISTS oauth_pending_states_provider_id_check;
ALTER TABLE cloud_mesh.oauth_pending_states
  ADD CONSTRAINT oauth_pending_states_provider_id_check
  CHECK (provider_id IN (
    'github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'
  ));

ALTER TABLE cloud_mesh.execution_audit_events
  DROP CONSTRAINT IF EXISTS execution_audit_events_provider_id_check;
ALTER TABLE cloud_mesh.execution_audit_events
  ADD CONSTRAINT execution_audit_events_provider_id_check
  CHECK (provider_id IN (
    'github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'
  ));
