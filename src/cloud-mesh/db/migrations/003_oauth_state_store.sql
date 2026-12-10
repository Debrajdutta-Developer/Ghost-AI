CREATE TABLE IF NOT EXISTS cloud_mesh.oauth_pending_states (
  state_hash text PRIMARY KEY CHECK (state_hash ~ '^[A-Za-z0-9_-]{43}$'),
  user_id text NOT NULL CHECK (length(user_id) BETWEEN 1 AND 256),
  provider_id text NOT NULL CHECK (provider_id IN ('github', 'cloudflare', 'google-drive', 'neon')),
  redirect_uri text NOT NULL CHECK (length(redirect_uri) BETWEEN 1 AND 2048),
  algorithm text NOT NULL CHECK (algorithm = 'A256GCM-ENVELOPE'),
  key_version integer NOT NULL CHECK (key_version > 0),
  verifier_ciphertext text NOT NULL,
  verifier_nonce text NOT NULL,
  wrapped_data_key text NOT NULL,
  wrapping_nonce text NOT NULL,
  nonce text NOT NULL CHECK (length(nonce) BETWEEN 40 AND 64),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS oauth_pending_states_expiry_idx
  ON cloud_mesh.oauth_pending_states (expires_at);

ALTER TABLE cloud_mesh.oauth_pending_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_mesh.oauth_pending_states FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oauth_pending_states_owner_policy ON cloud_mesh.oauth_pending_states;
CREATE POLICY oauth_pending_states_owner_policy ON cloud_mesh.oauth_pending_states
  USING (user_id = current_setting('cloud_mesh.user_id', true))
  WITH CHECK (user_id = current_setting('cloud_mesh.user_id', true));

-- Callback requests are unauthenticated, so consumption is keyed by the
-- high-entropy SHA-256 state digest. The function returns only one matching
-- unexpired record and deletes it in the same statement (atomic one-time use).
CREATE OR REPLACE FUNCTION cloud_mesh.consume_oauth_state(
  p_state_hash text,
  p_now timestamptz DEFAULT now()
)
RETURNS TABLE (
  state_hash text,
  user_id text,
  provider_id text,
  redirect_uri text,
  algorithm text,
  key_version integer,
  verifier_ciphertext text,
  verifier_nonce text,
  wrapped_data_key text,
  wrapping_nonce text,
  nonce text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, cloud_mesh
SET row_security = off
AS $$
BEGIN
  IF p_state_hash IS NULL OR p_state_hash !~ '^[A-Za-z0-9_-]{43}$' THEN
    RETURN;
  END IF;

  RETURN QUERY
    DELETE FROM cloud_mesh.oauth_pending_states AS pending
    WHERE pending.state_hash = p_state_hash
      AND pending.expires_at > p_now
    RETURNING pending.state_hash, pending.user_id, pending.provider_id,
      pending.redirect_uri, pending.algorithm, pending.key_version,
      pending.verifier_ciphertext, pending.verifier_nonce,
      pending.wrapped_data_key, pending.wrapping_nonce,
      pending.nonce, pending.expires_at;

  -- Remove an expired matching state as well; it can never be consumed.
  DELETE FROM cloud_mesh.oauth_pending_states AS pending
    WHERE pending.state_hash = p_state_hash
      AND pending.expires_at <= p_now;
END;
$$;

REVOKE ALL ON FUNCTION cloud_mesh.consume_oauth_state(text, timestamptz) FROM PUBLIC;
