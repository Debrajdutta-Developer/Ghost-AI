BEGIN;

CREATE TABLE IF NOT EXISTS cloud_mesh.provider_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_id text NOT NULL CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  scopes text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'expired', 'revoked', 'error')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider_id, id)
);

CREATE INDEX IF NOT EXISTS provider_grants_user_provider_status_idx
  ON cloud_mesh.provider_grants (user_id, provider_id, status);

CREATE TABLE IF NOT EXISTS cloud_mesh.encrypted_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_grant_id uuid NOT NULL,
  credential_kind text NOT NULL CHECK (credential_kind IN ('access_token', 'refresh_token')),
  algorithm text NOT NULL CHECK (algorithm = 'A256GCM-ENVELOPE'),
  key_version integer NOT NULL CHECK (key_version > 0),
  ciphertext text NOT NULL,
  nonce text NOT NULL,
  wrapped_data_key text NOT NULL,
  wrapping_nonce text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_grant_id, credential_kind),
  CONSTRAINT encrypted_credentials_grant_owner_fk
    FOREIGN KEY (user_id, provider_grant_id)
    REFERENCES cloud_mesh.provider_grants (user_id, id)
    ON DELETE CASCADE
);

ALTER TABLE cloud_mesh.provider_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.provider_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.encrypted_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.encrypted_credentials FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS provider_grants_owner_policy ON cloud_mesh.provider_grants;
CREATE POLICY provider_grants_owner_policy ON cloud_mesh.provider_grants
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));

DROP POLICY IF EXISTS encrypted_credentials_owner_policy ON cloud_mesh.encrypted_credentials;
CREATE POLICY encrypted_credentials_owner_policy ON cloud_mesh.encrypted_credentials
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));

COMMIT;
