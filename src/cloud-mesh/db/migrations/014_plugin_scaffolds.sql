ALTER TABLE public.ghost_plugin_drafts
  ADD COLUMN IF NOT EXISTS scaffold jsonb NOT NULL DEFAULT '{"schemaVersion":1,"files":{}}'::jsonb;
