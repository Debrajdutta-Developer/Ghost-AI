/**
 * GHOST AI Express Server
 *
 * Responsibilities:
 * - Own server-side configuration and provider selection (Gemini or FreeModel)
 * - Expose validated /api/health, /api/ai/status, and /api/ai/analyze endpoints
 * - Serve Vite dev middleware in development and static dist/ in production
 * - Keep provider API keys strictly server-side
 */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { loadServerConfig } from './src/lib/config/server-config.ts';
import { GeminiProvider } from './src/lib/ai/gemini-provider.ts';
import { FreeModelProvider } from './src/lib/ai/freemodel-provider.ts';
import type { AIProvider, ResearchAnalysisMode } from './src/lib/ai/provider.ts';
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

async function startServer(): Promise<void> {
  const config = loadServerConfig();
  const aiProvider: AIProvider =
    config.aiProvider === 'freemodel'
      ? new FreeModelProvider(config)
      : new GeminiProvider(config);

  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ghost-ai',
      sandboxMode: config.sandboxMode,
    });
  });

  app.get('/api/ai/status', async (_req, res) => {
    const status = await aiProvider.getStatus();
    res.json(status);
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const taskQuestion = typeof body.taskQuestion === 'string' ? body.taskQuestion.trim() : '';
    const domain = typeof body.domain === 'string' ? (body.domain.trim() as ResearchDomain) : '';
    const mode = typeof body.mode === 'string' ? (body.mode.trim() as ResearchAnalysisMode) : '';
    const contextSummary =
      typeof body.contextSummary === 'string' ? body.contextSummary.trim() : '';

    if (taskQuestion.length < 10 || taskQuestion.length > 2000) {
      res.status(400).json({
        error: 'taskQuestion must be a string between 10 and 2000 characters.',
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
      const message =
        error instanceof Error ? error.message : 'Unexpected error during research analysis.';
      const statusCode =
        message.includes('API key is not configured') || message.includes('configuration')
          ? 503
          : 502;
      res.status(statusCode).json({ error: message });
    }
  });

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
    console.log(`GHOST AI server listening on http://0.0.0.0:${config.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GHOST AI server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
