/**
 * Server-only environment configuration for GHOST AI.
 * Secret credentials must never be imported by browser code.
 */

export type AIProviderName = 'gemini' | 'freemodel';
export type SandboxMode = 'strict' | 'standard';

export interface ServerConfig {
  nodeEnv: string;
  port: number;
  aiProvider: AIProviderName;
  aiModel: string;
  geminiApiKey: string | undefined;
  freeModelApiKey: string | undefined;
  minReplicationsForDiscovery: number;
  sandboxMode: SandboxMode;
}

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function readSecret(raw: string | undefined, placeholders: string[] = []): string | undefined {
  const value = raw?.trim();
  return value && !placeholders.includes(value) ? value : undefined;
}

export function loadServerConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const port = parsePositiveInt(env.PORT, 3000, 1, 65535);
  const rawProvider = env.GHOST_AI_PROVIDER?.trim().toLowerCase() || 'gemini';
  if (rawProvider !== 'gemini' && rawProvider !== 'freemodel') {
    throw new Error('GHOST_AI_PROVIDER must be either "gemini" or "freemodel".');
  }
  const aiProvider: AIProviderName = rawProvider;
  const aiModel =
    env.GHOST_AI_MODEL?.trim() ||
    (aiProvider === 'freemodel' ? 'gpt-6-luna' : 'gemini-4-hydrogen');
  const rawSandbox = env.GHOST_SANDBOX_MODE?.trim().toLowerCase();
  const sandboxMode: SandboxMode = rawSandbox === 'standard' ? 'standard' : 'strict';
  const minReplicationsForDiscovery = parsePositiveInt(
    env.GHOST_MIN_REPLICATIONS_FOR_DISCOVERY,
    2,
    1,
    100,
  );

  const geminiApiKey = readSecret(env.GEMINI_API_KEY, [
    'YOUR_GEMINI_API_KEY',
    'MY_GEMINI_API_KEY',
  ]);
  const freeModelApiKey = readSecret(env.FREEMODEL_API_KEY, [
    'YOUR_FREEMODEL_API_KEY',
  ]);

  return {
    nodeEnv,
    port,
    aiProvider,
    aiModel,
    geminiApiKey,
    freeModelApiKey,
    minReplicationsForDiscovery,
    sandboxMode,
  };
}
