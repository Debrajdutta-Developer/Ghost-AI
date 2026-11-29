/**
 * Server-side AIProvider factory selecting GeminiProvider or FreeModelProvider
 * based on validated ServerConfig (GHOST_AI_PROVIDER).
 */

import { ConfigurationError, type ServerConfig } from '../config/server-config.ts';
import type { AIProvider } from './provider.ts';
import { GeminiProvider } from './gemini-provider.ts';
import { FreeModelProvider } from './freemodel-provider.ts';

export function createAIProvider(config: ServerConfig): AIProvider {
  if (config.aiProvider === 'gemini') {
    return new GeminiProvider(config);
  }
  if (config.aiProvider === 'freemodel') {
    return new FreeModelProvider(config);
  }
  throw new ConfigurationError(
    `Unsupported GHOST_AI_PROVIDER "${String(config.aiProvider)}". Supported providers are "gemini" and "freemodel".`,
  );
}
