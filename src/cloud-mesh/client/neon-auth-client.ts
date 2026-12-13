import { createInternalNeonAuth } from '@neon/auth';

// The public createAuthClient() exposes only Better Auth methods. Cloud-Mesh needs
// Neon's signed JWT, so use the SDK's exported auth wrapper for its JWT helper.
const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim();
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
