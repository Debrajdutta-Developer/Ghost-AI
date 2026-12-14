import { Router, type Response } from 'express';
import type { PluginDraftRepository } from './plugin-draft-repository.ts';
import { PLUGIN_CATALOG } from './catalog.ts';
import { validatePluginManifest } from './plugin-manifest.ts';
import { buildPluginScaffold } from './plugin-scaffold.ts';

function userId(res: Response): string | null {
  const value = res.locals.ghostUserId;
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : null;
}

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function createPluginRouter(repository?: PluginDraftRepository) {
  const router = Router();

  router.use((_req, res, next) => {
    if (!userId(res)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!repository) { res.status(503).json({ error: 'plugin_storage_unavailable' }); return; }
    next();
  });

  router.get('/catalog', (_req, res) => {
    res.json({ plugins: PLUGIN_CATALOG });
  });

  router.get('/drafts', async (_req, res) => {
    try { res.json({ drafts: await repository!.list(userId(res)!) }); }
    catch { res.status(503).json({ error: 'plugin_storage_unavailable' }); }
  });

  router.post('/drafts', async (req, res) => {
    const validation = validatePluginManifest(req.body?.manifest);
    if (!validation.ok) { res.status(400).json({ error: validation.error }); return; }
    try {
      const scaffold = buildPluginScaffold(validation.manifest);
      const draft = await repository!.create(userId(res)!, validation.manifest, scaffold);
      res.status(201).json({ draft, executable: false, message: 'Draft saved. Review, test in isolation, and approve before installation.' });
    } catch { res.status(503).json({ error: 'plugin_storage_unavailable' }); }
  });

  router.get('/drafts/:id/scaffold', async (req, res) => {
    if (!validId(req.params.id)) { res.status(400).json({ error: 'invalid_plugin_draft_id' }); return; }
    try {
      const draft = await repository!.get(userId(res)!, req.params.id);
      if (!draft) { res.status(404).json({ error: 'plugin_draft_not_found' }); return; }
      res.json({ name: draft.name, scaffold: draft.scaffold, executable: false });
    } catch { res.status(503).json({ error: 'plugin_storage_unavailable' }); }
  });
  router.delete('/drafts/:id', async (req, res) => {
    if (!validId(req.params.id)) { res.status(400).json({ error: 'invalid_plugin_draft_id' }); return; }
    try {
      if (!await repository!.remove(userId(res)!, req.params.id)) { res.status(404).json({ error: 'plugin_draft_not_found' }); return; }
      res.status(204).end();
    } catch { res.status(503).json({ error: 'plugin_storage_unavailable' }); }
  });

  return router;
}
