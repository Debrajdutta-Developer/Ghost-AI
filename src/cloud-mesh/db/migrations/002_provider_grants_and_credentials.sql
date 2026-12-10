CREATE TABLE IF NOT EXISTS cloud_mesh.provider_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_id text NOT NULL CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  provider_account_id text CHECK (provider_account_id IS NULL OR length(provider_account_id) <= 256),
  scopes text[] NOT NULL CHECK (cardinality(scopes) BETWEEN 1 AND 100),
  status text NOT NULL CHECK (status IN ('active', 'expired', 'revoked')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CHECK ((status = 'revoked') = (revoked_at IS NOT NULL)),
  UNIQUE (id, user_id, provider_id)
);
CREATE INDEX IF NOT EXISTS cloud_mesh_provider_grants_owner_idx ON cloud_mesh.provider_grants (user_id, provider_id, status, expires_at DESC);
ALTER TABLE cloud_mesh.provider_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.provider_grants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cloud_mesh_provider_grants_owner_policy ON cloud_mesh.provider_grants;
CREATE POLICY cloud_mesh_provider_grants_owner_policy ON cloud_mesh.provider_grants
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));

CREATE TABLE IF NOT EXISTS cloud_mesh.provider_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_id text NOT NULL CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  grant_id uuid NOT NULL,
  key_id text NOT NULL CHECK (length(key_id) BETWEEN 1 AND 64),
  algorithm text NOT NULL CHECK (algorithm = 'A256GCM'),
  envelope_version smallint NOT NULL CHECK (envelope_version = 1),
  nonce bytea NOT NULL CHECK (octet_length(nonce) = 12),
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) BETWEEN 17 AND 65552),
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz,
  UNIQUE (grant_id),
  FOREIGN KEY (grant_id, user_id, provider_id)
    REFERENCES cloud_mesh.provider_grants(id, user_id, provider_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS cloud_mesh_provider_credentials_owner_idx ON cloud_mesh.provider_credentials (user_id, provider_id);
ALTER TABLE cloud_mesh.provider_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.provider_credentials FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cloud_mesh_provider_credentials_owner_policy ON cloud_mesh.provider_credentials;
CREATE POLICY cloud_mesh_provider_credentials_owner_policy ON cloud_mesh.provider_credentials
  USING (user_id = current_setting('cloud_mesh.user_id', true) AND EXISTS (
    SELECT 1 FROM cloud_mesh.provider_grants grant_row
    WHERE grant_row.id = grant_id AND grant_row.user_id = current_setting('cloud_mesh.user_id', true)
  ))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true) AND EXISTS (
    SELECT 1 FROM cloud_mesh.provider_grants grant_row
    WHERE grant_row.id = grant_id AND grant_row.user_id = current_setting('cloud_mesh.user_id', true)
  ));
