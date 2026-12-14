import { Router, type Response } from 'express';
import type { LibraryRepository } from './postgres-library-repository.ts';
import { validateLibraryUpload } from './library-validation.ts';

function userId(res: Response): string | null {
  const value = res.locals.ghostUserId;
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : null;
}
function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function createLibraryRouter(repository?: LibraryRepository) {
  const router = Router();
  router.use((_req, res, next) => {
    if (!userId(res)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!repository) { res.status(503).json({ error: 'library_storage_unavailable' }); return; }
    next();
  });

  router.get('/', async (_req, res) => {
    try { res.json({ files: await repository!.list(userId(res)!) }); }
    catch { res.status(503).json({ error: 'library_storage_unavailable' }); }
  });

  router.post('/', async (req, res) => {
    const validation = validateLibraryUpload(req.body);
    if (!validation.ok) { res.status(400).json({ error: validation.error }); return; }
    try { res.status(201).json({ file: await repository!.save(userId(res)!, validation.upload) }); }
    catch (error) {
      if (error instanceof Error && error.message === 'library_quota_exceeded') { res.status(413).json({ error: 'library_quota_exceeded' }); return; }
      res.status(503).json({ error: 'library_storage_unavailable' });
    }
  });

  router.get('/:id/content', async (req, res) => {
    if (!validId(req.params.id)) { res.status(400).json({ error: 'invalid_library_file_id' }); return; }
    try {
      const stored = await repository!.read(userId(res)!, req.params.id);
      if (!stored) { res.status(404).json({ error: 'library_file_not_found' }); return; }
      res.setHeader('Content-Type', stored.item.mimeType);
      res.setHeader('Content-Length', String(stored.item.sizeBytes));
      res.setHeader('Content-Disposition', 'attachment; filename="' + stored.item.filename.replace(/["\\\\]/g, '_') + '"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(stored.bytes);
    } catch { res.status(503).json({ error: 'library_storage_unavailable' }); }
  });

  router.delete('/:id', async (req, res) => {
    if (!validId(req.params.id)) { res.status(400).json({ error: 'invalid_library_file_id' }); return; }
    try {
      if (!await repository!.remove(userId(res)!, req.params.id)) { res.status(404).json({ error: 'library_file_not_found' }); return; }
      res.status(204).end();
    } catch { res.status(503).json({ error: 'library_storage_unavailable' }); }
  });
  return router;
}
