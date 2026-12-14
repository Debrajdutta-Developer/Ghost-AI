-- Media-worker control plane. Functions are SECURITY INVOKER, not SECURITY DEFINER.
DROP FUNCTION IF EXISTS public.ghost_media_claim_next(text,text[],text[],integer);
-- Pre-provision ghost_media_worker_runtime as a dedicated NOLOGIN, non-BYPASSRLS group role.
-- A separate trusted dispatcher login must be a member of this group role.

CREATE TABLE IF NOT EXISTS public.ghost_media_library_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  job_id uuid NOT NULL UNIQUE REFERENCES public.ghost_media_jobs(id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('image','video','music')),
  filename text NOT NULL CHECK (length(filename) BETWEEN 1 AND 180),
  mime_type text NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/ogg')),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 1073741824),
  object_key text NOT NULL UNIQUE CHECK (object_key ~ '^media/library/(image|video|music)/[0-9a-f-]{36}/[A-Za-z0-9_-]+\.(png|jpg|webp|mp4|webm|mp3|wav|ogg)
  p_worker_id text,
  p_media_types text[],
  p_model_ids text[],
  p_lease_seconds integer DEFAULT 180,
  p_max_concurrent integer DEFAULT 1
)
RETURNS SETOF public.ghost_media_jobs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  candidate uuid;
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR COALESCE(cardinality(p_media_types), 0) = 0
     OR COALESCE(cardinality(p_model_ids), 0) = 0
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900
     OR p_max_concurrent IS NULL OR p_max_concurrent NOT BETWEEN 1 AND 8
     OR EXISTS (SELECT 1 FROM unnest(p_media_types) AS x WHERE x NOT IN ('image','video','music'))
     OR EXISTS (SELECT 1 FROM unnest(p_model_ids) AS x WHERE length(x) NOT BETWEEN 2 AND 128) THEN
    RAISE EXCEPTION 'invalid_media_worker_claim';
  END IF;

  -- Serialize claim admission per worker so concurrent polls cannot exceed its slot limit.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_worker_id, 0));

  SELECT j.id INTO candidate
  FROM public.ghost_media_jobs AS j
  WHERE j.status = 'queued'
    AND j.attempt < j.max_attempts
    AND j.media_type = ANY(p_media_types)
    AND j.model_id = ANY(p_model_ids)
    AND (SELECT count(*) FROM public.ghost_media_jobs AS active
         WHERE active.worker_id = p_worker_id AND active.status IN ('claimed','running')
           AND active.lease_expires_at > now()) < p_max_concurrent
  ORDER BY j.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF candidate IS NULL THEN RETURN; END IF;

  RETURN QUERY
  UPDATE public.ghost_media_jobs AS j
  SET status = 'claimed',
      worker_id = p_worker_id,
      attempt = j.attempt + 1,
      lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  WHERE j.id = candidate AND j.status = 'queued'
  RETURNING j.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_start_job(
  p_job_id uuid, p_worker_id text, p_lease_seconds integer DEFAULT 180
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900 THEN
    RAISE EXCEPTION 'invalid_media_worker_start';
  END IF;
  UPDATE public.ghost_media_jobs
  SET status = 'running',
      lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status = 'claimed' AND lease_expires_at > now();
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_heartbeat(
  p_job_id uuid, p_worker_id text, p_lease_seconds integer DEFAULT 180
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900 THEN
    RAISE EXCEPTION 'invalid_media_worker_heartbeat';
  END IF;
  UPDATE public.ghost_media_jobs
  SET lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status IN ('claimed','running') AND lease_expires_at > now();
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_complete_job(
  p_job_id uuid, p_worker_id text, p_object_key text, p_mime_type text,
  p_output_size_bytes bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_object_key IS NULL OR length(p_object_key) NOT BETWEEN 1 AND 512
     OR p_object_key !~ '^[A-Za-z0-9_./-]+$'
     OR p_object_key ~ '(^|/)\.\.(/|$)'
     OR p_mime_type IS NULL
     OR p_mime_type NOT IN ('image/png','image/jpeg','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/ogg')
     OR p_output_size_bytes IS NULL
     OR p_output_size_bytes NOT BETWEEN 1 AND 1073741824 THEN
    RAISE EXCEPTION 'invalid_media_worker_output';
  END IF;
  UPDATE public.ghost_media_jobs
  SET status = 'succeeded', output_object_key = p_object_key,
      output_mime_type = p_mime_type, output_size_bytes = p_output_size_bytes,
      worker_id = NULL, lease_expires_at = NULL, error_code = NULL, updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status = 'running' AND lease_expires_at > now()
    AND p_object_key LIKE ('media/' || retention || '/' || media_type || '/' || id::text || '/%');

  IF FOUND THEN
    INSERT INTO public.ghost_media_library_items
      (owner_id, job_id, media_type, filename, mime_type, size_bytes, object_key)
    SELECT owner_id, id, media_type,
      'ghost-ai-' || id::text || '.' || CASE output_mime_type
        WHEN 'image/png' THEN 'png' WHEN 'image/jpeg' THEN 'jpg' WHEN 'image/webp' THEN 'webp'
        WHEN 'video/mp4' THEN 'mp4' WHEN 'video/webm' THEN 'webm'
        WHEN 'audio/mpeg' THEN 'mp3' WHEN 'audio/wav' THEN 'wav' ELSE 'ogg' END,
      output_mime_type, output_size_bytes, output_object_key
    FROM public.ghost_media_jobs
    WHERE id = p_job_id AND retention = 'library'
    ON CONFLICT (job_id) DO NOTHING;
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_fail_job(
  p_job_id uuid, p_worker_id text, p_error_code text, p_retryable boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  next_status text;
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_error_code IS NULL OR p_error_code !~ '^[a-z0-9_]{1,80}$'
     OR p_retryable IS NULL THEN
    RAISE EXCEPTION 'invalid_media_worker_failure';
  END IF;

  UPDATE public.ghost_media_jobs AS j
  SET status = CASE WHEN p_retryable AND j.attempt < j.max_attempts THEN 'queued' ELSE 'failed' END,
      worker_id = NULL, lease_expires_at = NULL,
      error_code = p_error_code, updated_at = now()
  WHERE j.id = p_job_id AND j.worker_id = p_worker_id
    AND j.status IN ('claimed','running') AND j.lease_expires_at > now()
  RETURNING j.status INTO next_status;
  RETURN next_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_requeue_expired_leases()
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE affected integer;
BEGIN
  WITH stale AS (
    SELECT id FROM public.ghost_media_jobs
    WHERE status IN ('claimed','running') AND lease_expires_at <= now()
    ORDER BY lease_expires_at ASC
    LIMIT 500
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.ghost_media_jobs AS j
  SET status = CASE WHEN j.attempt < j.max_attempts THEN 'queued' ELSE 'failed' END,
      worker_id = NULL, lease_expires_at = NULL,
      error_code = 'worker_lease_expired', updated_at = now()
  FROM stale
  WHERE j.id = stale.id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_start_job(uuid,text,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_heartbeat(uuid,text,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_complete_job(uuid,text,text,text,bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_fail_job(uuid,text,text,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_requeue_expired_leases() FROM PUBLIC;

DO $$
DECLARE
  role_is_safe boolean;
BEGIN
  SELECT (NOT rolsuper AND NOT rolbypassrls AND NOT rolcanlogin)
    INTO role_is_safe
  FROM pg_catalog.pg_roles
  WHERE rolname = 'ghost_media_worker_runtime';

  IF COALESCE(role_is_safe, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Pre-provision ghost_media_worker_runtime as NOLOGIN and without SUPERUSER or BYPASSRLS';
  END IF;

  GRANT USAGE ON SCHEMA public TO ghost_media_worker_runtime;
  GRANT SELECT ON public.ghost_media_jobs TO ghost_media_worker_runtime;
  GRANT SELECT, INSERT ON public.ghost_media_library_items TO ghost_media_worker_runtime;
  DROP POLICY IF EXISTS ghost_media_library_worker_policy ON public.ghost_media_library_items;
  CREATE POLICY ghost_media_library_worker_policy ON public.ghost_media_library_items
    TO ghost_media_worker_runtime USING (true) WITH CHECK (true);
  GRANT UPDATE (
    status, attempt, worker_id, lease_expires_at, output_object_key,
    output_mime_type, output_size_bytes, error_code, updated_at
  ) ON public.ghost_media_jobs TO ghost_media_worker_runtime;

  DROP POLICY IF EXISTS ghost_media_jobs_worker_policy ON public.ghost_media_jobs;
  CREATE POLICY ghost_media_jobs_worker_policy ON public.ghost_media_jobs
    TO ghost_media_worker_runtime USING (true) WITH CHECK (true);

  GRANT EXECUTE ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_start_job(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_heartbeat(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_complete_job(uuid,text,text,text,bigint) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_fail_job(uuid,text,text,boolean) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_requeue_expired_leases() TO ghost_media_worker_runtime;
END;
$$;
),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghost_media_library_owner_created_idx
  ON public.ghost_media_library_items(owner_id, created_at DESC);
ALTER TABLE public.ghost_media_library_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_media_library_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ghost_media_library_owner_policy ON public.ghost_media_library_items;
CREATE POLICY ghost_media_library_owner_policy ON public.ghost_media_library_items
  USING (owner_id = current_setting('app.ghost_user_id', true))
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true));
REVOKE ALL ON public.ghost_media_library_items FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.ghost_media_claim_next(
  p_worker_id text,
  p_media_types text[],
  p_model_ids text[],
  p_lease_seconds integer DEFAULT 180,
  p_max_concurrent integer DEFAULT 1
)
RETURNS SETOF public.ghost_media_jobs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  candidate uuid;
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR COALESCE(cardinality(p_media_types), 0) = 0
     OR COALESCE(cardinality(p_model_ids), 0) = 0
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900
     OR p_max_concurrent IS NULL OR p_max_concurrent NOT BETWEEN 1 AND 8
     OR EXISTS (SELECT 1 FROM unnest(p_media_types) AS x WHERE x NOT IN ('image','video','music'))
     OR EXISTS (SELECT 1 FROM unnest(p_model_ids) AS x WHERE length(x) NOT BETWEEN 2 AND 128) THEN
    RAISE EXCEPTION 'invalid_media_worker_claim';
  END IF;

  -- Serialize claim admission per worker so concurrent polls cannot exceed its slot limit.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_worker_id, 0));

  SELECT j.id INTO candidate
  FROM public.ghost_media_jobs AS j
  WHERE j.status = 'queued'
    AND j.attempt < j.max_attempts
    AND j.media_type = ANY(p_media_types)
    AND j.model_id = ANY(p_model_ids)
    AND (SELECT count(*) FROM public.ghost_media_jobs AS active
         WHERE active.worker_id = p_worker_id AND active.status IN ('claimed','running')
           AND active.lease_expires_at > now()) < p_max_concurrent
  ORDER BY j.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF candidate IS NULL THEN RETURN; END IF;

  RETURN QUERY
  UPDATE public.ghost_media_jobs AS j
  SET status = 'claimed',
      worker_id = p_worker_id,
      attempt = j.attempt + 1,
      lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  WHERE j.id = candidate AND j.status = 'queued'
  RETURNING j.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_start_job(
  p_job_id uuid, p_worker_id text, p_lease_seconds integer DEFAULT 180
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900 THEN
    RAISE EXCEPTION 'invalid_media_worker_start';
  END IF;
  UPDATE public.ghost_media_jobs
  SET status = 'running',
      lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status = 'claimed' AND lease_expires_at > now();
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_heartbeat(
  p_job_id uuid, p_worker_id text, p_lease_seconds integer DEFAULT 180
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900 THEN
    RAISE EXCEPTION 'invalid_media_worker_heartbeat';
  END IF;
  UPDATE public.ghost_media_jobs
  SET lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status IN ('claimed','running') AND lease_expires_at > now();
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_complete_job(
  p_job_id uuid, p_worker_id text, p_object_key text, p_mime_type text,
  p_output_size_bytes bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_object_key IS NULL OR length(p_object_key) NOT BETWEEN 1 AND 512
     OR p_object_key !~ '^[A-Za-z0-9_./-]+$'
     OR p_object_key ~ '(^|/)\.\.(/|$)'
     OR p_mime_type IS NULL
     OR p_mime_type NOT IN ('image/png','image/jpeg','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/ogg')
     OR p_output_size_bytes IS NULL
     OR p_output_size_bytes NOT BETWEEN 1 AND 1073741824 THEN
    RAISE EXCEPTION 'invalid_media_worker_output';
  END IF;
  UPDATE public.ghost_media_jobs
  SET status = 'succeeded', output_object_key = p_object_key,
      output_mime_type = p_mime_type, output_size_bytes = p_output_size_bytes,
      worker_id = NULL, lease_expires_at = NULL, error_code = NULL, updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status = 'running' AND lease_expires_at > now()
    AND p_object_key LIKE ('media/' || retention || '/' || media_type || '/' || id::text || '/%');
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_fail_job(
  p_job_id uuid, p_worker_id text, p_error_code text, p_retryable boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  next_status text;
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 128
     OR p_error_code IS NULL OR p_error_code !~ '^[a-z0-9_]{1,80}$'
     OR p_retryable IS NULL THEN
    RAISE EXCEPTION 'invalid_media_worker_failure';
  END IF;

  UPDATE public.ghost_media_jobs AS j
  SET status = CASE WHEN p_retryable AND j.attempt < j.max_attempts THEN 'queued' ELSE 'failed' END,
      worker_id = NULL, lease_expires_at = NULL,
      error_code = p_error_code, updated_at = now()
  WHERE j.id = p_job_id AND j.worker_id = p_worker_id
    AND j.status IN ('claimed','running') AND j.lease_expires_at > now()
  RETURNING j.status INTO next_status;
  RETURN next_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.ghost_media_requeue_expired_leases()
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE affected integer;
BEGIN
  WITH stale AS (
    SELECT id FROM public.ghost_media_jobs
    WHERE status IN ('claimed','running') AND lease_expires_at <= now()
    ORDER BY lease_expires_at ASC
    LIMIT 500
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.ghost_media_jobs AS j
  SET status = CASE WHEN j.attempt < j.max_attempts THEN 'queued' ELSE 'failed' END,
      worker_id = NULL, lease_expires_at = NULL,
      error_code = 'worker_lease_expired', updated_at = now()
  FROM stale
  WHERE j.id = stale.id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_start_job(uuid,text,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_heartbeat(uuid,text,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_complete_job(uuid,text,text,text,bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_fail_job(uuid,text,text,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ghost_media_requeue_expired_leases() FROM PUBLIC;

DO $$
DECLARE
  role_is_safe boolean;
BEGIN
  SELECT (NOT rolsuper AND NOT rolbypassrls AND NOT rolcanlogin)
    INTO role_is_safe
  FROM pg_catalog.pg_roles
  WHERE rolname = 'ghost_media_worker_runtime';

  IF COALESCE(role_is_safe, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Pre-provision ghost_media_worker_runtime as NOLOGIN and without SUPERUSER or BYPASSRLS';
  END IF;

  GRANT USAGE ON SCHEMA public TO ghost_media_worker_runtime;
  GRANT SELECT ON public.ghost_media_jobs TO ghost_media_worker_runtime;
  GRANT UPDATE (
    status, attempt, worker_id, lease_expires_at, output_object_key,
    output_mime_type, output_size_bytes, error_code, updated_at
  ) ON public.ghost_media_jobs TO ghost_media_worker_runtime;

  DROP POLICY IF EXISTS ghost_media_jobs_worker_policy ON public.ghost_media_jobs;
  CREATE POLICY ghost_media_jobs_worker_policy ON public.ghost_media_jobs
    TO ghost_media_worker_runtime USING (true) WITH CHECK (true);

  GRANT EXECUTE ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_start_job(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_heartbeat(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_complete_job(uuid,text,text,text,bigint) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_fail_job(uuid,text,text,boolean) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_requeue_expired_leases() TO ghost_media_worker_runtime;
END;
$$;
