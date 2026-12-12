import { createAuthClient } from '@neon/auth';

const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim();

export const neonAuthClient = authUrl ? createAuthClient(authUrl) : null;

export function getNeonAuthConfigurationError(): string | null {
  return authUrl ? null : 'Neon Auth is not configured for this frontend deployment.';
}

export async function getNeonBearerToken(): Promise<string> {
  if (!neonAuthClient) throw new Error(getNeonAuthConfigurationError() ?? 'Authentication unavailable.');
  const token = await neonAuthClient.getJWTToken?.();
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('Unable to obtain an authenticated session token.');
  }
  return token;
}
