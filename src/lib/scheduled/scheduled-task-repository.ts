import { timingSafeEqual } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';

export type ScheduleInterval = 0 | 3600 | 86400 | 604800;
export interface ScheduledTask {
  id: string;
  prompt: string;
  intervalSeconds: ScheduleInterval | null;
  nextRunAt: string;
  status: 'scheduled' | 'running' | 'completed' | 'failed' | 'cancelled';
  createdAt: string;
  lastRunAt: string | null;
}
export interface ClaimedScheduledTask {
  id: string;
  ownerId: string;
  prompt: string;
  intervalSeconds: number;
  attempts: number;
}
export interface ScheduledRun {
  id: string;
  taskId: string;
  status: 'succeeded' | 'failed';
  result: unknown;
  errorCode: string | null;
  startedAt: string;
  finishedAt: string;
}
export interface ScheduledTaskRepository {
  list(userId: string): Promise<ScheduledTask[]>;
  create(userId: string, prompt: string, runAt: Date, intervalSeconds: ScheduleInterval): Promise<ScheduledTask>;
  cancel(userId: string, id: string): Promise<boolean>;
  history(userId: string, id: string): Promise<ScheduledRun[]>;
  claimDue(limit: number): Promise<ClaimedScheduledTask[]>;
  finish(task: ClaimedScheduledTask, result: unknown): Promise<void>;
  fail(task: ClaimedScheduledTask, errorCode: string): Promise<void>;
}
function idValid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export class PostgresScheduledTaskRepository implements ScheduledTaskRepository {
  constructor(private readonly pool: Pool) {}
  private async scoped<T>(userId: string, work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.ghost_user_id', $1, true)", [userId]);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }
  list(userId: string): Promise<ScheduledTask[]> {
    return this.scoped(userId, async (client) => {
      const r = await client.query('SELECT id, prompt, interval_seconds AS "intervalSeconds", next_run_at AS "nextRunAt", status, created_at AS "createdAt", last_run_at AS "lastRunAt" FROM public.ghost_scheduled_tasks WHERE owner_id=$1 ORDER BY next_run_at ASC LIMIT 100', [userId]);
      return r.rows as ScheduledTask[];
    });
  }
  create(userId: string, prompt: string, runAt: Date, intervalSeconds: ScheduleInterval): Promise<ScheduledTask> {
    return this.scoped(userId, async (client) => {
      const r = await client.query('INSERT INTO public.ghost_scheduled_tasks(owner_id,prompt,interval_seconds,next_run_at) VALUES($1,$2,$3,$4) RETURNING id,prompt,interval_seconds AS "intervalSeconds",next_run_at AS "nextRunAt",status,created_at AS "createdAt",last_run_at AS "lastRunAt"', [userId,prompt,intervalSeconds || null,runAt.toISOString()]);
      return r.rows[0] as ScheduledTask;
    });
  }
  cancel(userId: string, id: string): Promise<boolean> {
    if (!idValid(id)) return Promise.resolve(false);
    return this.scoped(userId, async (client) => {
      const r = await client.query("UPDATE public.ghost_scheduled_tasks SET status='cancelled', updated_at=now() WHERE id=$1 AND owner_id=$2 AND status IN ('scheduled','failed') RETURNING id", [id,userId]);
      return r.rowCount === 1;
    });
  }
  history(userId: string, id: string): Promise<ScheduledRun[]> {
    if (!idValid(id)) return Promise.resolve([]);
    return this.scoped(userId, async (client) => {
      const r = await client.query('SELECT r.id,r.task_id AS "taskId",r.status,r.result,r.error_code AS "errorCode",r.started_at AS "startedAt",r.finished_at AS "finishedAt" FROM public.ghost_scheduled_task_runs r JOIN public.ghost_scheduled_tasks t ON t.id=r.task_id WHERE t.owner_id=$1 AND t.id=$2 ORDER BY r.started_at DESC LIMIT 50',[userId,id]);
      return r.rows as ScheduledRun[];
    });
  }
  async claimDue(limit: number): Promise<ClaimedScheduledTask[]> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.ghost_scheduler', 'true', true)");
      await client.query("UPDATE public.ghost_scheduled_tasks SET status=CASE WHEN interval_seconds IS NULL AND attempts >= 5 THEN 'failed' ELSE 'scheduled' END, lease_until=NULL, updated_at=now() WHERE status='running' AND lease_until < now()");
      const r = await client.query(
        "WITH due AS (SELECT id FROM public.ghost_scheduled_tasks WHERE status='scheduled' AND next_run_at <= now() ORDER BY next_run_at FOR UPDATE SKIP LOCKED LIMIT $1) UPDATE public.ghost_scheduled_tasks t SET status='running', lease_until=now()+interval '4 minutes', attempts=attempts+1, updated_at=now() FROM due WHERE t.id=due.id RETURNING t.id,t.owner_id,t.prompt,t.interval_seconds,t.attempts",
        [Math.max(1,Math.min(limit,10))],
      );
      await client.query('COMMIT');
      return (r.rows as Array<{id:string;owner_id:string;prompt:string;interval_seconds:number|null;attempts:number}>).map((row) => ({ id: row.id, ownerId: row.owner_id, prompt: row.prompt, intervalSeconds: row.interval_seconds ?? 0, attempts: row.attempts }));
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }
  async finish(task: ClaimedScheduledTask, result: unknown): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.ghost_scheduler', 'true', true)");
      await client.query("INSERT INTO public.ghost_scheduled_task_runs(task_id,owner_id,status,result) VALUES($1,$2,'succeeded',$3::jsonb)",[task.id,task.ownerId,JSON.stringify(result)]);
      await client.query("UPDATE public.ghost_scheduled_tasks SET status=CASE WHEN interval_seconds IS NULL THEN 'completed' ELSE 'scheduled' END, next_run_at=CASE WHEN interval_seconds IS NULL THEN next_run_at ELSE now() + make_interval(secs => interval_seconds) END, last_run_at=now(), lease_until=NULL, attempts=0, updated_at=now() WHERE id=$1 AND owner_id=$2",[task.id,task.ownerId]);
      await client.query('COMMIT');
    } catch(error) { await client.query('ROLLBACK').catch(()=>undefined); throw error; }
    finally { client.release(); }
  }
  async fail(task: ClaimedScheduledTask, errorCode: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.ghost_scheduler', 'true', true)");
      await client.query("INSERT INTO public.ghost_scheduled_task_runs(task_id,owner_id,status,error_code) VALUES($1,$2,'failed',$3)",[task.id,task.ownerId,errorCode.slice(0,80)]);
      await client.query("UPDATE public.ghost_scheduled_tasks SET status=CASE WHEN attempts >= 5 AND interval_seconds IS NULL THEN 'failed' ELSE 'scheduled' END, next_run_at=CASE WHEN interval_seconds IS NOT NULL THEN now() + make_interval(secs => interval_seconds) ELSE now()+make_interval(secs => LEAST(3600, 30 * (2 ^ LEAST(attempts,6))::int)) END, lease_until=NULL, updated_at=now() WHERE id=$1 AND owner_id=$2",[task.id,task.ownerId]);
      await client.query('COMMIT');
    } catch(error) { await client.query('ROLLBACK').catch(()=>undefined); throw error; }
    finally { client.release(); }
  }
}

export function dispatchSecretMatches(expected: string | undefined, supplied: string | undefined): boolean {
  if (!expected || !supplied || !/^[A-Za-z0-9_-]{32,256}$/.test(expected) || !/^[A-Za-z0-9_-]{32,256}$/.test(supplied)) return false;
  const expectedBytes = Buffer.from(expected, 'utf8');
  const suppliedBytes = Buffer.from(supplied, 'utf8');
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}
