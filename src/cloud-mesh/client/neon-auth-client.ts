import { createAuthClient } from '@neon/auth';

const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim();

export const neonAuthClient = authUrl ? createAuthClient(authUrl) : null;

export function getNeonAuthConfigurationError(): string | null {
  return authUrl ? null : 'Neon Auth is not configured for this frontend deployment.';
}

export async function getNeonBearerToken(): Promise<string> {
  if (!neonAuthClient) throw new Error(getNeonAuthConfigurationError() ?? 'Authentication unavailable.');
  const result = await neonAuthClient.token();
  if (result.error || !result.data?.token) {
    throw new Error(result.error?.message || 'Unable to obtain an authenticated session token.');
  }
  return result.data.token;
}
