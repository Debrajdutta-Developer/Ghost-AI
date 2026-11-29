/**
 * Safe browser-side configuration.
 *
 * Strictly limited to non-secret VITE_* variables. Secret API keys must NEVER
 * be read or exposed in client configuration.
 */

export interface ClientConfig {
  appName: string;
  apiBaseUrl: string;
  minReplicationsForDiscovery: number;
}

function readMetaEnv(key: string): string | undefined {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    return meta.env?.[key];
  } catch {
    return undefined;
  }
}

export function loadClientConfig(): ClientConfig {
  const appName = readMetaEnv('VITE_APP_NAME')?.trim() || 'GHOST AI';
  const apiBaseUrl = readMetaEnv('VITE_API_BASE_URL')?.trim() || '/api';

  return {
    appName,
    apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''),
    minReplicationsForDiscovery: 2,
  };
}
