-- Bind each one-time OAuth state to the exact pending provider grant.
-- Nullable for compatibility with any short-lived pre-migration states; the
-- application rejects records without a grant_id.
ALTER TABLE cloud_mesh.oauth_pending_states
  ADD COLUMN IF NOT EXISTS grant_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'oauth_pending_states_grant_owner_fk'
      AND conrelid = 'cloud_mesh.oauth_pending_states'::regclass
  ) THEN
    ALTER TABLE cloud_mesh.oauth_pending_states
      ADD CONSTRAINT oauth_pending_states_grant_owner_fk
      FOREIGN KEY (user_id, grant_id)
      REFERENCES cloud_mesh.provider_grants (user_id, id)
      ON DELETE CASCADE;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS oauth_pending_states_grant_idx
  ON cloud_mesh.oauth_pending_states (user_id, grant_id);

DROP FUNCTION IF EXISTS cloud_mesh.consume_oauth_state(text, timestamptz);

CREATE FUNCTION cloud_mesh.consume_oauth_state(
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
  expires_at timestamptz,
  grant_id uuid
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
      pending.nonce, pending.expires_at, pending.grant_id;

  DELETE FROM cloud_mesh.oauth_pending_states AS pending
    WHERE pending.state_hash = p_state_hash
      AND pending.expires_at <= p_now;
END;
$$;
