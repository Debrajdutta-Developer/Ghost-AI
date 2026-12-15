-- Durable, owner-scoped media jobs. Large media bytes live in object storage, never here.
CREATE TABLE IF NOT EXISTS public.ghost_media_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  media_type text NOT NULL CHECK (media_type IN ('image','video','music')),
  prompt text NOT NULL CHECK (length(prompt) BETWEEN 1 AND 4000),
  model_id text NOT NULL CHECK (length(model_id) BETWEEN 2 AND 128),
  model_revision text NOT NULL DEFAULT 'unresolved' CHECK (length(model_revision) BETWEEN 1 AND 128),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','claimed','running','succeeded','failed','cancelled','expired')),
  retention text NOT NULL CHECK (retention IN ('temporary','library')),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 128),
  request_options jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(request_options) = 'object'),
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  max_attempts integer NOT NULL DEFAULT 2 CHECK (max_attempts BETWEEN 1 AND 5),
  worker_id text,
  lease_expires_at timestamptz,
  output_object_key text,
  output_mime_type text,
  output_size_bytes bigint CHECK (output_size_bytes IS NULL OR output_size_bytes BETWEEN 1 AND 1073741824),
  error_code text CHECK (error_code IS NULL OR error_code ~ '^[a-z0-9_]{1,80}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  UNIQUE(owner_id, idempotency_key),
  CHECK (
    (status IN ('claimed','running') AND worker_id IS NOT NULL AND lease_expires_at IS NOT NULL)
    OR status NOT IN ('claimed','running')
  ),
  CHECK (
    (status = 'succeeded' AND output_object_key IS NOT NULL AND output_mime_type IS NOT NULL)
    OR status <> 'succeeded'
  )
);

CREATE INDEX IF NOT EXISTS ghost_media_jobs_queue_idx
  ON public.ghost_media_jobs(status, created_at)
  WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS ghost_media_jobs_expired_lease_idx
  ON public.ghost_media_jobs(lease_expires_at)
  WHERE status IN ('claimed','running');

CREATE INDEX IF NOT EXISTS ghost_media_jobs_owner_created_idx
  ON public.ghost_media_jobs(owner_id, created_at DESC);

ALTER TABLE public.ghost_media_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_media_jobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ghost_media_jobs_owner_policy ON public.ghost_media_jobs;
CREATE POLICY ghost_media_jobs_owner_policy ON public.ghost_media_jobs
  USING (owner_id = current_setting('app.ghost_user_id', true))
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true));

REVOKE ALL ON public.ghost_media_jobs FROM PUBLIC;

DO $$
DECLARE role_is_safe boolean;
BEGIN
  SELECT (NOT rolsuper AND NOT rolbypassrls AND NOT rolcanlogin)
    INTO role_is_safe FROM pg_catalog.pg_roles WHERE rolname = 'ghost_media_api_runtime';
  IF COALESCE(role_is_safe, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Pre-provision ghost_media_api_runtime as NOLOGIN and without SUPERUSER or BYPASSRLS';
  END IF;
  GRANT USAGE ON SCHEMA public TO ghost_media_api_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.ghost_media_jobs TO ghost_media_api_runtime;
END;
$$;
