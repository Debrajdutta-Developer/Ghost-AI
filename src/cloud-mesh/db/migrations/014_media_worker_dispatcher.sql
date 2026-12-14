-- Media-worker control plane. Functions are SECURITY INVOKER, not SECURITY DEFINER.
-- Pre-provision ghost_media_worker_runtime as a dedicated NOLOGIN, non-BYPASSRLS group role.
-- Worker connections must use a separate login that is a member of this role.

CREATE OR REPLACE FUNCTION public.ghost_media_claim_next(
  p_worker_id text,
  p_media_types text[],
  p_model_ids text[],
  p_lease_seconds integer DEFAULT 180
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
     OR EXISTS (SELECT 1 FROM unnest(p_media_types) AS x WHERE x NOT IN ('image','video','music'))
     OR EXISTS (SELECT 1 FROM unnest(p_model_ids) AS x WHERE length(x) NOT BETWEEN 2 AND 128) THEN
    RAISE EXCEPTION 'invalid_media_worker_claim';
  END IF;

  -- Any live dispatcher can recover bounded batches of expired work before claiming.
  PERFORM public.ghost_media_requeue_expired_leases();

  SELECT j.id INTO candidate
  FROM public.ghost_media_jobs AS j
  WHERE j.status = 'queued'
    AND j.attempt < j.max_attempts
    AND j.media_type = ANY(p_media_types)
    AND j.model_id = ANY(p_model_ids)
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
     OR p_mime_type IS NULL OR p_mime_type NOT IN ('image/png','image/jpeg','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/ogg')
     OR p_output_size_bytes IS NULL OR p_output_size_bytes NOT BETWEEN 1 AND 1073741824 THEN
    RAISE EXCEPTION 'invalid_media_worker_output';
  END IF;
  UPDATE public.ghost_media_jobs
  SET status = 'succeeded', output_object_key = p_object_key,
      output_mime_type = p_mime_type, output_size_bytes = p_output_size_bytes,
      worker_id = NULL, lease_expires_at = NULL, error_code = NULL, updated_at = now()
  WHERE id = p_job_id AND worker_id = p_worker_id
    AND status = 'running' AND lease_expires_at > now();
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
     OR p_error_code IS NULL OR p_error_code !~ '^[a-z0-9_]{1,80}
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

REVOKE ALL ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer) FROM PUBLIC;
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

  GRANT EXECUTE ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_start_job(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_heartbeat(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_complete_job(uuid,text,text,text,bigint) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_fail_job(uuid,text,text,boolean) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_requeue_expired_leases() TO ghost_media_worker_runtime;
END;
$$;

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

REVOKE ALL ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer) FROM PUBLIC;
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

  GRANT EXECUTE ON FUNCTION public.ghost_media_claim_next(text,text[],text[],integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_start_job(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_heartbeat(uuid,text,integer) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_complete_job(uuid,text,text,text,bigint) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_fail_job(uuid,text,text,boolean) TO ghost_media_worker_runtime;
  GRANT EXECUTE ON FUNCTION public.ghost_media_requeue_expired_leases() TO ghost_media_worker_runtime;
END;
$$;
