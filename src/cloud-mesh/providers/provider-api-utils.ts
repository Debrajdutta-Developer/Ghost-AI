import type { CloudMeshProviderId } from '../core/types';

export interface ServerCredentialResolver {
  /** Resolves plaintext credentials only inside the trusted server runtime. */
  getAccessToken(userId: string, providerId: CloudMeshProviderId): Promise<string>;
}

export type ProviderFetch = typeof fetch;

export class ProviderApiError extends Error {
  constructor(
    readonly providerId: CloudMeshProviderId,
    readonly code: 'credential_unavailable' | 'provider_unavailable' | 'provider_rejected' | 'invalid_response',
  ) {
    super(code);
    this.name = 'ProviderApiError';
  }
}

export async function requestProviderJson(
  input: {
    providerId: CloudMeshProviderId;
    url: URL;
    token: string;
    fetcher: ProviderFetch;
    headers?: Record<string, string>;
  },
): Promise<unknown> {
  if (!input.token || input.token.length > 16_384 || /[\r\n]/.test(input.token)) {
    throw new ProviderApiError(input.providerId, 'credential_unavailable');
  }
  let response: Response;
  try {
    response = await input.fetcher(input.url.toString(), {
      method: 'GET',
      headers: {
        ...input.headers,
        Authorization: 'Bearer ' + input.token,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new ProviderApiError(input.providerId, 'provider_unavailable');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new ProviderApiError(input.providerId, 'provider_rejected');
  }
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > 512_000) {
    await response.body?.cancel().catch(() => undefined);
    throw new ProviderApiError(input.providerId, 'invalid_response');
  }
  let body: string;
  try {
    body = await response.text();
  } catch {
    throw new ProviderApiError(input.providerId, 'invalid_response');
  }
  if (new TextEncoder().encode(body).byteLength > 512_000) {
    throw new ProviderApiError(input.providerId, 'invalid_response');
  }
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new ProviderApiError(input.providerId, 'invalid_response');
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function boundedLimit(value: unknown, fallback = 10, max = 10): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > max) {
    throw new Error('invalid_limit');
  }
  return Number(value);
}

export function assertOwner(userId: string): void {
  if (!userId.trim() || userId.length > 256) throw new Error('invalid_owner');
}
