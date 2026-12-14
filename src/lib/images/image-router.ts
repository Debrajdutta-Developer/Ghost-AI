import { createHash, randomUUID } from 'node:crypto';
import { Router, type Response } from 'express';
import type { ImageGenerator } from './cloudflare-image-generator.ts';
import type { LibraryRepository } from '../library/postgres-library-repository.ts';

function userId(res: Response): string | null {
  const value = res.locals.ghostUserId;
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : null;
}

export function createImageRouter(options: { generator?: ImageGenerator; library?: LibraryRepository }) {
  const router = Router();
  router.use((_req, res, next) => {
    if (!userId(res)) { res.status(401).json({ error: 'unauthorized' }); return; }
    next();
  });

  router.get('/status', (_req, res) => {
    res.json({
      configured: Boolean(options.generator && options.library),
      provider: options.generator ? 'cloudflare-workers-ai' : null,
      model: options.generator ? '@cf/black-forest-labs/flux-1-schnell' : null,
    });
  });

  router.post('/generate', async (req, res) => {
    if (!options.generator || !options.library) { res.status(503).json({ error: 'image_generation_not_configured' }); return; }
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const steps = req.body?.steps === undefined ? 4 : Number(req.body.steps);
    if (!prompt || prompt.length > 2048 || !Number.isInteger(steps) || steps < 4 || steps > 8) {
      res.status(400).json({ error: 'invalid_image_request' });
      return;
    }
    try {
      const bytes = await options.generator.generate(prompt, steps);
      const filename = 'ghost-ai-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8) + '.jpg';
      const file = await options.library.save(userId(res)!, {
        filename,
        mimeType: 'image/jpeg',
        bytes,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
      res.status(201).json({ file, provider: 'cloudflare-workers-ai', model: '@cf/black-forest-labs/flux-1-schnell' });
    } catch (error) {
      if (error instanceof Error && error.message === 'library_quota_exceeded') {
        res.status(413).json({ error: 'library_quota_exceeded' });
        return;
      }
      res.status(502).json({ error: 'image_generation_failed' });
    }
  });
  return router;
}
