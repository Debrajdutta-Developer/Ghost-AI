import { Router, type Request, type Response } from 'express';
import type { ConversationRepository } from './postgres-conversation-repository.ts';

function userId(res: Response): string | null {
  const value = res.locals.ghostUserId;
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : null;
}
function validTitle(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 200;
}
const validDomains = new Set(['mathematics_theoretical','physics_quantum','chemistry_biology','ai_ml','computer_science_algorithms','robotics_engineering','cybersecurity_defense']);
const validModes = new Set(['propose_hypothesis','critique_evidence','design_experiment']);
function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function createConversationRouter(repository?: ConversationRepository) {
  const router = Router();
  router.use((_req, res, next) => {
    if (!userId(res)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!repository) { res.status(503).json({ error: 'conversation_storage_unavailable' }); return; }
    next();
  });

  router.get('/', async (_req, res) => {
    try { res.json({ conversations: await repository!.list(userId(res)!) }); }
    catch { res.status(503).json({ error: 'conversation_storage_unavailable' }); }
  });

  router.post('/', async (req, res) => {
    if (!validTitle(req.body?.title) || (req.body?.domain !== undefined && !validDomains.has(req.body.domain)) || (req.body?.mode !== undefined && !validModes.has(req.body.mode))) { res.status(400).json({ error: 'invalid_conversation' }); return; }
    try { res.status(201).json({ conversation: await repository!.create(userId(res)!, req.body.title.trim(), req.body.domain, req.body.mode) }); }
    catch { res.status(503).json({ error: 'conversation_storage_unavailable' }); }
  });

  router.patch('/:id', async (req, res) => {
    if (!validId(req.params.id) || !validTitle(req.body?.title)) { res.status(400).json({ error: 'invalid_request' }); return; }
    try {
      const conversation = await repository!.rename(userId(res)!, req.params.id, req.body.title.trim());
      if (!conversation) { res.status(404).json({ error: 'conversation_not_found' }); return; }
      res.json({ conversation });
    } catch { res.status(503).json({ error: 'conversation_storage_unavailable' }); }
  });

  router.delete('/:id', async (req, res) => {
    if (!validId(req.params.id)) { res.status(400).json({ error: 'invalid_conversation_id' }); return; }
    try {
      if (!await repository!.remove(userId(res)!, req.params.id)) { res.status(404).json({ error: 'conversation_not_found' }); return; }
      res.status(204).end();
    } catch { res.status(503).json({ error: 'conversation_storage_unavailable' }); }
  });

  router.get('/:id/messages', async (req, res) => {
    if (!validId(req.params.id)) { res.status(400).json({ error: 'invalid_conversation_id' }); return; }
    try {
      const messages = await repository!.listMessages(userId(res)!, req.params.id);
      if (!messages) { res.status(404).json({ error: 'conversation_not_found' }); return; }
      res.json({ messages });
    } catch { res.status(503).json({ error: 'conversation_storage_unavailable' }); }
  });

  router.post('/:id/messages', async (req, res) => {
    const { role, content, domain, mode } = req.body ?? {};
    if (!validId(req.params.id) || !['user', 'assistant'].includes(role) ||
        typeof content !== 'string' || content.trim().length < 1 || content.length > 40000 || (domain !== undefined && !validDomains.has(domain)) || (mode !== undefined && !validModes.has(mode))) {
      res.status(400).json({ error: 'invalid_message' }); return;
    }
    try {
      const message = await repository!.addMessage(userId(res)!, req.params.id, role, content.trim(), domain, mode);
      if (!message) { res.status(404).json({ error: 'conversation_not_found' }); return; }
      res.status(201).json({ message });
    } catch { res.status(503).json({ error: 'conversation_storage_unavailable' }); }
  });
  return router;
}
