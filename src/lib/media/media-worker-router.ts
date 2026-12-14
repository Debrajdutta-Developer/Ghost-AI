import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import type { MediaWorkerRepository } from './postgres-media-worker-repository.ts';
import type { MediaType } from './media-contract.ts';
import type { MediaObjectStorage } from './s3-compatible-media-object-storage.ts';
import type { MediaModelRegistry } from './media-model-registry.ts';

export interface RegisteredMediaWorker {
  id: string;
  token: string;
  mediaTypes: readonly MediaType[];
  modelIds: readonly string[];
  maxConcurrentJobs: number;
}

export function parseMediaWorkerRegistry(raw: string | undefined, models?: MediaModelRegistry): readonly RegisteredMediaWorker[] {
  if (!raw) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('invalid_media_worker_registry'); }
  if (!Array.isArray(parsed) || parsed.length > 100) throw new Error('invalid_media_worker_registry');
  const ids = new Set<string>();
  return parsed.map((entry): RegisteredMediaWorker => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('invalid_media_worker_registry');
    const value = entry as Record<string, unknown>;
    if (typeof value.id !== 'string' || !/^[a-zA-Z0-9_-]{3,64}$/.test(value.id) || ids.has(value.id) ||
        typeof value.token !== 'string' || value.token.length < 32 || value.token.length > 256 ||
        !Array.isArray(value.mediaTypes) || value.mediaTypes.length === 0 ||
        !value.mediaTypes.every((item) => item === 'image' || item === 'video' || item === 'music') ||
        !Array.isArray(value.modelIds) || value.modelIds.length === 0 ||
        !value.modelIds.every((item) => typeof item === 'string' && /^[a-z0-9][a-z0-9._/-]{1,127}$/i.test(item)) ||
        typeof value.maxConcurrentJobs !== 'number' || !Number.isInteger(value.maxConcurrentJobs) || value.maxConcurrentJobs < 1 || value.maxConcurrentJobs > 8) {
      throw new Error('invalid_media_worker_registry');
    }
    const mediaTypes = value.mediaTypes as MediaType[];
    const modelIds = value.modelIds as string[];
    if (models && modelIds.some((modelId) => {
      const model = models.getEnabled(modelId);
      return !model || !mediaTypes.includes(model.mediaType);
    })) throw new Error('worker_model_not_enabled');
    ids.add(value.id);
    return { id: value.id, token: value.token, mediaTypes, modelIds, maxConcurrentJobs: value.maxConcurrentJobs };
  });
}

function safeTokenEqual(candidate: string, expected: string): boolean {
  const a = createHash('sha256').update(candidate).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export function createMediaWorkerRouter(options: {
  repository?: MediaWorkerRepository;
  workers: readonly RegisteredMediaWorker[];
  storage?: MediaObjectStorage;
}) {
  const router = Router();
  const authenticate = (req: Request, res: Response, next: NextFunction) => {
    const match = (req.header('authorization') ?? '').match(/^Bearer ([^\s]+)$/i);
    const worker = match ? options.workers.find((item) => safeTokenEqual(match[1], item.token)) : undefined;
    if (!worker) { res.status(401).json({ error: 'worker_unauthorized' }); return; }
    if (!options.repository) { res.status(503).json({ error: 'media_dispatcher_unavailable' }); return; }
    res.locals.mediaWorker = worker;
    next();
  };
  router.use(authenticate);

  router.post('/claim', async (_req, res) => {
    const worker = res.locals.mediaWorker as RegisteredMediaWorker;
    try {
      const job = await options.repository!.claimNext({
        workerId: worker.id, mediaTypes: worker.mediaTypes, modelIds: worker.modelIds, maxConcurrentJobs: worker.maxConcurrentJobs,
      });
      res.status(200).json({ job });
    } catch {
      res.status(503).json({ error: 'media_claim_failed' });
    }
  });

  router.post('/:jobId/start', async (req, res) => {
    const worker = res.locals.mediaWorker as RegisteredMediaWorker;
    try {
      const ok = await options.repository!.start(req.params.jobId, worker.id);
      res.status(ok ? 200 : 409).json({ started: ok });
    } catch { res.status(503).json({ error: 'media_start_failed' }); }
  });

  router.post('/:jobId/heartbeat', async (req, res) => {
    const worker = res.locals.mediaWorker as RegisteredMediaWorker;
    try {
      const ok = await options.repository!.heartbeat(req.params.jobId, worker.id);
      res.status(ok ? 200 : 409).json({ renewed: ok });
    } catch { res.status(503).json({ error: 'media_heartbeat_failed' }); }
  });

  router.post('/:jobId/upload-url', async (req, res) => {
    const worker = res.locals.mediaWorker as RegisteredMediaWorker;
    if (!options.storage) { res.status(503).json({ error: 'media_object_storage_unavailable' }); return; }
    const jobId = req.params.jobId;
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) { res.status(400).json({ error: 'invalid_job_id' }); return; }
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body.mimeType !== 'string') { res.status(400).json({ error: 'invalid_media_output' }); return; }
    try {
      const job = await options.repository!.getActiveJob(jobId, worker.id);
      if (!job) { res.status(409).json({ error: 'media_job_not_owned_by_worker' }); return; }
      const allowedMime: Record<string, readonly string[]> = {
        image: ['image/png','image/jpeg','image/webp'],
        video: ['video/mp4','video/webm'],
        music: ['audio/mpeg','audio/wav','audio/ogg'],
      };
      if (!allowedMime[job.mediaType].includes(body.mimeType)) { res.status(400).json({ error: 'media_output_type_mismatch' }); return; }
      const signed = options.storage.createUploadUrl({
        jobId, mediaType: job.mediaType, retention: job.retention, mimeType: body.mimeType,
      });
      res.status(200).json(signed);
    } catch { res.status(503).json({ error: 'media_upload_url_failed' }); }
  });

  router.post('/:jobId/complete', async (req, res) => {
    const worker = res.locals.mediaWorker as RegisteredMediaWorker;
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body.objectKey !== 'string' || typeof body.mimeType !== 'string' ||
        typeof body.sizeBytes !== 'number' || !Number.isSafeInteger(body.sizeBytes)) {
      res.status(400).json({ error: 'invalid_media_output' }); return;
    }
    try {
      const ok = await options.repository!.complete(req.params.jobId, worker.id, {
        objectKey: body.objectKey, mimeType: body.mimeType, sizeBytes: body.sizeBytes,
      });
      res.status(ok ? 200 : 409).json({ completed: ok });
    } catch { res.status(400).json({ error: 'media_output_rejected' }); }
  });

  router.post('/:jobId/fail', async (req, res) => {
    const worker = res.locals.mediaWorker as RegisteredMediaWorker;
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body.errorCode !== 'string' || typeof body.retryable !== 'boolean') {
      res.status(400).json({ error: 'invalid_media_failure' }); return;
    }
    try {
      const status = await options.repository!.fail(req.params.jobId, worker.id, body.errorCode, body.retryable);
      res.status(status ? 200 : 409).json({ status });
    } catch { res.status(400).json({ error: 'media_failure_rejected' }); }
  });
  return router;
}
