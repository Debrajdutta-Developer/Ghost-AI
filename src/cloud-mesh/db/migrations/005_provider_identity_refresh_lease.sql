-- Persist verified GitHub identity and coordinate refresh-token rotation.
ALTER TABLE cloud_mesh.provider_grants
  ADD COLUMN IF NOT EXISTS external_account_id text,
  ADD COLUMN IF NOT EXISTS external_account_login text,
  ADD COLUMN IF NOT EXISTS refresh_lock_token uuid,
  ADD COLUMN IF NOT EXISTS refresh_lock_expires_at timestamptz;

ALTER TABLE cloud_mesh.provider_grants
  ADD CONSTRAINT provider_grants_refresh_lock_pair_check
  CHECK ((refresh_lock_token IS NULL) = (refresh_lock_expires_at IS NULL));

CREATE INDEX IF NOT EXISTS provider_grants_refresh_lease_idx
  ON cloud_mesh.provider_grants (refresh_lock_expires_at)
  WHERE refresh_lock_token IS NOT NULL;
