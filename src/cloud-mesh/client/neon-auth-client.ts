import { createInternalNeonAuth } from '@neon/auth';

// Vite provides import.meta.env in the browser. Node-based tests do not,
// so read the optional environment object safely in both runtimes.
const authUrl = import.meta.env?.VITE_NEON_AUTH_URL?.trim();
const neonAuth = authUrl ? createInternalNeonAuth(authUrl) : null;

export const neonAuthClient = neonAuth?.adapter ?? null;

export function getNeonAuthConfigurationError(): string | null {
  return authUrl ? null : 'Neon Auth is not configured for this frontend deployment.';
}

export async function getNeonBearerToken(): Promise<string> {
  if (!neonAuth) throw new Error(getNeonAuthConfigurationError() ?? 'Authentication unavailable.');
  const token = await neonAuth.getJWTToken();
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('Unable to obtain an authenticated session token.');
  }
  return token;
}
