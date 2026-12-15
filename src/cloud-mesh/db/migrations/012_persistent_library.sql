-- Owner-scoped persistent Library files with a strict database storage quota.
CREATE TABLE IF NOT EXISTS public.ghost_library_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  filename text NOT NULL CHECK (length(filename) BETWEEN 1 AND 180),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf','text/plain','text/markdown','text/csv','application/json','image/png','image/jpeg','image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (octet_length(content) = size_bytes)
);
CREATE INDEX IF NOT EXISTS ghost_library_files_owner_created_idx
  ON public.ghost_library_files(owner_id, created_at DESC);
ALTER TABLE public.ghost_library_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_library_files FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ghost_library_files_owner_policy ON public.ghost_library_files;
CREATE POLICY ghost_library_files_owner_policy ON public.ghost_library_files
  USING (owner_id = current_setting('app.ghost_user_id', true))
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true));
REVOKE ALL ON public.ghost_library_files FROM PUBLIC;
