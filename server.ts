/**
 * GHOST AI Express Server
 *
 * Responsibilities:
 * - Own server-side configuration and provider selection (Gemini or FreeModel)
 * - Expose validated /api/health, /api/ai/status, and /api/ai/analyze endpoints
 * - Serve Vite dev middleware in development and static dist/ in production
 * - Keep provider API keys strictly server-side and sanitize all error responses
 */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { createServer as createViteServer } from 'vite';
import { loadServerConfig, type ServerConfig } from './src/lib/config/server-config.ts';
import { createAIProvider } from './src/lib/ai/factory.ts';
import {
  AIProviderError,
  type AIProvider,
  type ResearchAnalysisMode,
} from './src/lib/ai/provider.ts';
import { SecurityPolicyError } from './src/types/domain.ts';
import type { ResearchDomain } from './src/types/domain.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_DOMAINS: ReadonlySet<ResearchDomain> = new Set([
  'mathematics_theoretical',
  'physics_quantum',
  'chemistry_biology',
  'ai_ml',
  'computer_science_algorithms',
  'robotics_engineering',
  'cybersecurity_defense',
]);

const ALLOWED_MODES: ReadonlySet<ResearchAnalysisMode> = new Set([
  'propose_hypothesis',
  'critique_evidence',
  'design_experiment',
]);

export function createApiApp(config: ServerConfig, aiProvider: AIProvider): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ghost-ai',
      sandboxMode: config.sandboxMode,
    });
  });

  app.get('/api/ai/status', async (_req, res) => {
    try {
      const status = await aiProvider.getStatus();
      res.json({
        provider: status.provider,
        model: status.model,
        configured: Boolean(status.configured),
        sandboxMode: status.sandboxMode,
      });
    } catch {
      res.status(503).json({
        error: 'Unable to determine AI provider status.',
      });
    }
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const taskQuestion = typeof body.taskQuestion === 'string' ? body.taskQuestion.trim() : '';
    const domain = typeof body.domain === 'string' ? (body.domain.trim() as ResearchDomain) : '';
    const mode = typeof body.mode === 'string' ? (body.mode.trim() as ResearchAnalysisMode) : '';
    const contextSummary =
      typeof body.contextSummary === 'string' ? body.contextSummary.trim() : '';

    if (taskQuestion.length < 2 || taskQuestion.length > 2000) {
      res.status(400).json({
        error: 'taskQuestion must be a string between 2 and 2000 characters.',
      });
      return;
    }

    if (!ALLOWED_DOMAINS.has(domain as ResearchDomain)) {
      res.status(400).json({ error: 'Unsupported research domain.' });
      return;
    }

    if (!ALLOWED_MODES.has(mode as ResearchAnalysisMode)) {
      res.status(400).json({ error: 'Unsupported research analysis mode.' });
      return;
    }

    if (contextSummary.length > 4000) {
      res.status(400).json({ error: 'contextSummary must not exceed 4000 characters.' });
      return;
    }

    try {
      const result = await aiProvider.analyzeResearch({
        taskQuestion,
        domain: domain as ResearchDomain,
        mode: mode as ResearchAnalysisMode,
        contextSummary,
      });
      res.json(result);
    } catch (error) {
      if (error instanceof SecurityPolicyError) {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error instanceof AIProviderError) {
        res.status(error.statusCode).json({ error: error.publicMessage });
        return;
      }
      // Never expose raw upstream provider errors, stack traces, or credentials to clients.
      res.status(502).json({
        error: 'AI research analysis failed due to an upstream provider error.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  return app;
}

export async function startServer(): Promise<void> {
  const config = loadServerConfig();
  const aiProvider = createAIProvider(config);
  const app = createApiApp(config, aiProvider);

  const isProd = config.nodeEnv === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `GHOST AI server listening on http://0.0.0.0:${config.port} (provider=${config.aiProvider})`,
    );
  });
}

const isEntrypoint =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start GHOST AI server:', err instanceof Error ? err.message : 'Startup error');
    process.exit(1);
  });
}
