import { verifyGitHubSchedulerOidc } from './github-actions-oidc.ts';
import { Router, type Response } from 'express';
import type { ScheduleInterval, ScheduledTaskRepository } from './scheduled-task-repository.ts';
import { dispatchSecretMatches } from './scheduled-task-repository.ts';

function userId(res: Response): string | null {
  const value = res.locals.ghostUserId;
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : null;
}
const ALLOWED_INTERVALS = new Set([0,3600,86400,604800]);

export function createScheduledTaskRouter(options: {
  repository?: ScheduledTaskRepository;
  dispatchSecret?: string;
  execute?: (prompt: string, ownerId: string) => Promise<unknown>;
}) {
  const router = Router();
  router.use((_req,res,next) => {
    if (!userId(res)) { res.status(401).json({error:'unauthorized'}); return; }
    if (!options.repository) { res.status(503).json({error:'scheduler_storage_unavailable'}); return; }
    next();
  });
  router.get('/', async (_req,res) => {
    try { res.json({tasks:await options.repository!.list(userId(res)!)}); }
    catch { res.status(503).json({error:'scheduler_storage_unavailable'}); }
  });
  router.post('/', async (req,res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const runAtRaw = typeof req.body?.runAt === 'string' ? req.body.runAt : '';
    const interval = Number(req.body?.intervalSeconds ?? 0);
    const runAt = new Date(runAtRaw);
    if (!prompt || prompt.length > 2000 || !Number.isFinite(runAt.getTime()) ||
        runAt.getTime() < Date.now() + 60_000 || runAt.getTime() > Date.now() + 366 * 86_400_000 ||
        !Number.isInteger(interval) || !ALLOWED_INTERVALS.has(interval)) {
      res.status(400).json({error:'invalid_schedule'});
      return;
    }
    try { res.status(201).json({task:await options.repository!.create(userId(res)!,prompt,runAt,interval as ScheduleInterval)}); }
    catch { res.status(503).json({error:'scheduler_storage_unavailable'}); }
  });
  router.get('/:id/history', async (req,res) => {
    try { res.json({runs:await options.repository!.history(userId(res)!,req.params.id)}); }
    catch { res.status(503).json({error:'scheduler_storage_unavailable'}); }
  });
  router.delete('/:id', async (req,res) => {
    try {
      if (!await options.repository!.cancel(userId(res)!,req.params.id)) { res.status(404).json({error:'scheduled_task_not_found'}); return; }
      res.status(204).end();
    } catch { res.status(503).json({error:'scheduler_storage_unavailable'}); }
  });
  return router;
}

export function createSchedulerDispatchRouter(options: {
  repository?: ScheduledTaskRepository;
  secret?: string;
  execute?: (prompt: string, ownerId: string) => Promise<unknown>;
  verifyOidc?: (token: string) => Promise<boolean>;
}) {
  const router = Router();
  router.post('/dispatch', async (req,res) => {
    const bearer = req.header('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const secretAuthorized = dispatchSecretMatches(options.secret, bearer);
    const oidcAuthorized = !secretAuthorized && await (options.verifyOidc ?? verifyGitHubSchedulerOidc)(bearer);
    if (!secretAuthorized && !oidcAuthorized) {
      res.status(401).json({error:'unauthorized'});
      return;
    }
    if (!options.repository || !options.execute) { res.status(503).json({error:'scheduler_not_configured'}); return; }
    let tasks;
    try { tasks = await options.repository.claimDue(5); }
    catch { res.status(503).json({error:'scheduler_queue_unavailable'}); return; }
    const results: Array<{id:string;status:'succeeded'|'failed'}> = [];
    for (const task of tasks) {
      try {
        const result = await options.execute(task.prompt,task.ownerId);
        await options.repository.finish(task,result);
        results.push({id:task.id,status:'succeeded'});
      } catch {
        await options.repository.fail(task,'execution_failed').catch(()=>undefined);
        results.push({id:task.id,status:'failed'});
      }
    }
    res.json({claimed:tasks.length,results});
  });
  return router;
}
