import { Router, type Response } from 'express';
import type { MediaJobRepository } from './postgres-media-job-repository.ts';
import { validateMediaGenerationRequest } from './media-contract.ts';
import type { MediaObjectStorage } from './s3-compatible-media-object-storage.ts';
import type { MediaModelRegistry } from './media-model-registry.ts';

function ownerId(res: Response): string | null {
  const value = res.locals.ghostUserId;
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : null;
}

export function createMediaRouter(options: { repository?: MediaJobRepository; storage?: MediaObjectStorage; models?: MediaModelRegistry }) {
  const router = Router();
  router.use((_req, res, next) => {
    if (!ownerId(res)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!options.repository) { res.status(503).json({ error: 'media_jobs_unavailable' }); return; }
    next();
  });

  router.get('/library', async (_req, res) => {
    if (!options.storage) { res.status(503).json({ error: 'media_object_storage_unavailable' }); return; }
    try {
      const items = await options.repository!.listLibrary(ownerId(res)!);
      res.json({ items: items.map((item) => ({ ...item, downloadUrl: options.storage!.createDownloadUrl(item.objectKey) })) });
    } catch { res.status(503).json({ error: 'media_library_lookup_failed' }); }
  });

  router.get('/models', (_req, res) => {
    res.json({ models: options.models?.listEnabled() ?? [] });
  });

  router.post('/jobs', async (req, res) => {
    const parsed = validateMediaGenerationRequest(req.body);
    if (!parsed.valid) { res.status(400).json({ error: parsed.reason }); return; }
    if (!options.models?.getEnabled(parsed.value.modelId, parsed.value.mediaType)) {
      res.status(422).json({ error: 'media_model_unavailable_or_not_commercially_cleared' });
      return;
    }
    try {
      const result = await options.repository!.submit(ownerId(res)!, parsed.value);
      res.status(result.created ? 202 : 200).json({ job: result.job, created: result.created });
    } catch (error) {
      if (error instanceof Error && error.message === 'media_user_queue_limit') {
        res.status(429).json({ error: 'media_user_queue_limit', retryable: true });
        return;
      }
      if (error instanceof Error && error.message === 'idempotency_key_conflict') {
        res.status(409).json({ error: 'idempotency_key_conflict' });
        return;
      }
      res.status(503).json({ error: 'media_job_submission_failed' });
    }
  });

  router.get('/jobs/:jobId', async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.jobId)) { res.status(400).json({ error: 'invalid_job_id' }); return; }
    try {
      const job = await options.repository!.get(ownerId(res)!, req.params.jobId);
      if (!job) { res.status(404).json({ error: 'media_job_not_found' }); return; }
      const temporaryOutputExpired = job.expiresAt ? Date.parse(job.expiresAt) <= Date.now() : false;
      const downloadUrl = job.status === 'succeeded' && job.outputObjectKey && options.storage && !temporaryOutputExpired
        ? options.storage.createDownloadUrl(job.outputObjectKey)
        : undefined;
      res.json({ job, ...(downloadUrl ? { downloadUrl } : {}) });
    } catch {
      res.status(503).json({ error: 'media_job_lookup_failed' });
    }
  });

  router.delete('/jobs/:jobId', async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.jobId)) { res.status(400).json({ error: 'invalid_job_id' }); return; }
    try {
      const cancelled = await options.repository!.cancel(ownerId(res)!, req.params.jobId);
      if (!cancelled) {
        const job = await options.repository!.get(ownerId(res)!, req.params.jobId);
        res.status(job ? 409 : 404).json({ error: job ? 'job_not_cancellable' : 'media_job_not_found' });
        return;
      }
      res.status(200).json({ cancelled: true });
    } catch {
      res.status(503).json({ error: 'media_job_cancellation_failed' });
    }
  });
  return router;
}
