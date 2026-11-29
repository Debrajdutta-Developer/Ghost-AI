/**
 * Server-only environment configuration for GHOST AI.
 *
 * Never import this file from client/browser code. All secret credentials
 * (such as GEMINI_API_KEY) remain strictly inside server process.env.
 */

export type AIProviderName = 'gemini';
export type SandboxMode = 'strict' | 'standard';

export interface ServerConfig {
  nodeEnv: string;
  port: number;
  aiProvider: AIProviderName;
  aiModel: string;
  geminiApiKey: string | undefined;
  minReplicationsForDiscovery: number;
  sandboxMode: SandboxMode;
}

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw || !raw.trim()) {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

export function loadServerConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const port = parsePositiveInt(env.PORT, 3000, 1, 65535);
  const aiModel = env.GHOST_AI_MODEL?.trim() || 'gemini-4-hydrogen';
  const rawSandbox = env.GHOST_SANDBOX_MODE?.trim().toLowerCase();
  const sandboxMode: SandboxMode = rawSandbox === 'standard' ? 'standard' : 'strict';
  const minReplicationsForDiscovery = parsePositiveInt(
    env.GHOST_MIN_REPLICATIONS_FOR_DISCOVERY,
    2,
    1,
    100,
  );

  const rawKey = env.GEMINI_API_KEY?.trim();
  const geminiApiKey =
    rawKey && rawKey !== 'YOUR_GEMINI_API_KEY' && rawKey !== 'MY_GEMINI_API_KEY'
      ? rawKey
      : undefined;

  return {
    nodeEnv,
    port,
    aiProvider: 'gemini',
    aiModel,
    geminiApiKey,
    minReplicationsForDiscovery,
    sandboxMode,
  };
}
