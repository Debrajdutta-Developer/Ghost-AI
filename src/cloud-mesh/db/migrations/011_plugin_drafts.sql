-- User-owned plugin drafts. Drafts are data only and this table never stores executable code.
CREATE TABLE IF NOT EXISTS public.ghost_plugin_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  name text NOT NULL CHECK (name ~ '^[a-z][a-z0-9-]{2,48}$'),
  manifest jsonb NOT NULL CHECK (jsonb_typeof(manifest) = 'object'),
  status text NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id, name)
);
CREATE INDEX IF NOT EXISTS ghost_plugin_drafts_owner_updated_idx
  ON public.ghost_plugin_drafts(owner_id, updated_at DESC);

ALTER TABLE public.ghost_plugin_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_plugin_drafts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ghost_plugin_drafts_owner_policy ON public.ghost_plugin_drafts;
CREATE POLICY ghost_plugin_drafts_owner_policy ON public.ghost_plugin_drafts
  USING (owner_id = current_setting('app.ghost_user_id', true))
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true));
REVOKE ALL ON public.ghost_plugin_drafts FROM PUBLIC;
