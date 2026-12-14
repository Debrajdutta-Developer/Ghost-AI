-- Durable user schedules and execution history. Dispatch access is limited to server code.
CREATE TABLE IF NOT EXISTS public.ghost_scheduled_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  prompt text NOT NULL CHECK (length(prompt) BETWEEN 1 AND 2000),
  interval_seconds integer CHECK (interval_seconds IS NULL OR interval_seconds IN (3600,86400,604800)),
  next_run_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','running','completed','failed','cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 1000),
  lease_until timestamptz,
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghost_scheduled_tasks_due_idx ON public.ghost_scheduled_tasks(status,next_run_at) WHERE status IN ('scheduled','running');
CREATE INDEX IF NOT EXISTS ghost_scheduled_tasks_owner_idx ON public.ghost_scheduled_tasks(owner_id,next_run_at DESC);
CREATE TABLE IF NOT EXISTS public.ghost_scheduled_task_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.ghost_scheduled_tasks(id) ON DELETE CASCADE,
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  status text NOT NULL CHECK (status IN ('succeeded','failed')),
  result jsonb,
  error_code text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghost_scheduled_task_runs_task_idx ON public.ghost_scheduled_task_runs(task_id,started_at DESC);
ALTER TABLE public.ghost_scheduled_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_scheduled_tasks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ghost_scheduled_tasks_owner_policy ON public.ghost_scheduled_tasks;
CREATE POLICY ghost_scheduled_tasks_owner_policy ON public.ghost_scheduled_tasks
  USING (owner_id = current_setting('app.ghost_user_id', true) OR current_setting('app.ghost_scheduler', true) = 'true')
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true) OR current_setting('app.ghost_scheduler', true) = 'true');
ALTER TABLE public.ghost_scheduled_task_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_scheduled_task_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ghost_scheduled_task_runs_owner_policy ON public.ghost_scheduled_task_runs;
CREATE POLICY ghost_scheduled_task_runs_owner_policy ON public.ghost_scheduled_task_runs
  USING (owner_id = current_setting('app.ghost_user_id', true) OR current_setting('app.ghost_scheduler', true) = 'true')
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true) OR current_setting('app.ghost_scheduler', true) = 'true');
REVOKE ALL ON public.ghost_scheduled_tasks, public.ghost_scheduled_task_runs FROM PUBLIC;
