import type { EncryptedCredentialVault } from '../security/credential-vault';
import type { PostgresProviderGrantRepository } from '../db/postgres-provider-grant-repository';

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface ProviderCredentialConnectionResult {
  providerId: 'cloudflare' | 'neon' | 'render' | 'vercel';
  grantId: string;
  resourceAccess: 'read-only';
}

function requiredSecret(value: unknown, maxLength = 4096): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength || (value.includes('\r') || value.includes('\n'))) {
    throw new Error('invalid_provider_credential');
  }
  return value;
}

async function readProviderJson(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('provider_credential_verification_failed');
  }
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > 512_000) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('provider_credential_verification_failed');
  }
  let raw: string;
  try {
    raw = await response.text();
  } catch {
    throw new Error('provider_credential_verification_failed');
  }
  if (new TextEncoder().encode(raw).byteLength > 512_000) {
    throw new Error('provider_credential_verification_failed');
  }
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    throw new Error('provider_credential_verification_failed');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('provider_credential_verification_failed');
  }
  return value as Record<string, unknown>;
}

async function fetchProviderJson(
  fetcher: FetchLike,
  url: URL,
  token: string,
): Promise<Record<string, unknown>> {
  try {
    const response = await fetcher(url, {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    return await readProviderJson(response);
  } catch {
    throw new Error('provider_credential_verification_failed');
  }
}

async function fetchProviderArray(
  fetcher: FetchLike,
  url: URL,
  token: string,
): Promise<unknown[]> {
  try {
    const response = await fetcher(url, {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('provider_credential_verification_failed');
    }
    const declaredLength = Number(response.headers.get('content-length') ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > 512_000) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('provider_credential_verification_failed');
    }
    const raw = await response.text();
    if (new TextEncoder().encode(raw).byteLength > 512_000) {
      throw new Error('provider_credential_verification_failed');
    }
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) throw new Error('provider_credential_verification_failed');
    return value;
  } catch {
    throw new Error('provider_credential_verification_failed');
  }
}

/**
 * Validates user-supplied provider API tokens using bounded read-only inventory calls,
 * then stores them only as envelope-encrypted credentials in the owner vault.
 * The token is never returned or logged.
 */
export class ProviderCredentialConnectionService {
  constructor(
    private readonly grants: Pick<PostgresProviderGrantRepository, 'createPending' | 'activateReplacingProviderGrants' | 'revoke'>,
    private readonly vault: Pick<EncryptedCredentialVault, 'encrypt'>,
    private readonly fetcher: FetchLike = fetch,
  ) {}

  async connectCloudflare(input: {
    userId: string; accountId: string; apiToken: string;
  }): Promise<ProviderCredentialConnectionResult> {
    const accountId = requiredSecret(input.accountId, 32);
    const apiToken = requiredSecret(input.apiToken);
    if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('invalid_cloudflare_account_id');

    const url = new URL('https://api.cloudflare.com/client/v4/accounts/' +
      encodeURIComponent(accountId) + '/pages/projects');
    url.searchParams.set('page', '1');
    url.searchParams.set('per_page', '1');
    const payload = await fetchProviderJson(this.fetcher, url, apiToken);
    if (payload.success !== true || !Array.isArray(payload.result)) {
      throw new Error('cloudflare_pages_read_permission_required');
    }

    const grant = await this.grants.createPending(input.userId, 'cloudflare', ['pages:read']);
    try {
      const encrypted = await this.vault.encrypt({
        userId: input.userId, providerId: 'cloudflare', grantId: grant.id,
      }, apiToken);
      await this.grants.activateReplacingProviderGrants({
        userId: input.userId, providerId: 'cloudflare', grantId: grant.id, expiresAt: null,
        accessToken: encrypted, externalAccountId: accountId,
      });
      return { providerId: 'cloudflare', grantId: grant.id, resourceAccess: 'read-only' };
    } catch {
      await this.grants.revoke(input.userId, grant.id).catch(() => false);
      throw new Error('cloudflare_credential_storage_failed');
    }
  }


  async connectRender(input: {
    userId: string; apiKey: string;
  }): Promise<ProviderCredentialConnectionResult> {
    const apiKey = requiredSecret(input.apiKey);
    const url = new URL('https://api.render.com/v1/services');
    url.searchParams.set('limit', '1');
    const payload = await fetchProviderArray(this.fetcher, url, apiKey);
    if (!Array.isArray(payload)) throw new Error('render_service_read_permission_required');

    const grant = await this.grants.createPending(input.userId, 'render', ['services:read']);
    try {
      const encrypted = await this.vault.encrypt({
        userId: input.userId, providerId: 'render', grantId: grant.id,
      }, apiKey);
      await this.grants.activateReplacingProviderGrants({
        userId: input.userId, providerId: 'render', grantId: grant.id, expiresAt: null,
        accessToken: encrypted,
      });
      return { providerId: 'render', grantId: grant.id, resourceAccess: 'read-only' };
    } catch {
      await this.grants.revoke(input.userId, grant.id).catch(() => false);
      throw new Error('render_credential_storage_failed');
    }
  }

  async connectVercel(input: {
    userId: string; accessToken: string; teamId?: string;
  }): Promise<ProviderCredentialConnectionResult> {
    const accessToken = requiredSecret(input.accessToken);
    const url = new URL('https://api.vercel.com/v10/projects');
    url.searchParams.set('limit', '1');
    let teamId: string | undefined;
    if (input.teamId !== undefined) {
      teamId = requiredSecret(input.teamId, 128);
      if (!/^[A-Za-z0-9_-]{3,128}$/.test(teamId)) throw new Error('invalid_vercel_team_id');
      url.searchParams.set('teamId', teamId);
    }
    const payload = await fetchProviderJson(this.fetcher, url, accessToken);
    if (!Array.isArray(payload.projects)) throw new Error('vercel_project_read_permission_required');

    const grant = await this.grants.createPending(input.userId, 'vercel', ['projects:read']);
    try {
      const encrypted = await this.vault.encrypt({
        userId: input.userId, providerId: 'vercel', grantId: grant.id,
      }, accessToken);
      await this.grants.activateReplacingProviderGrants({
        userId: input.userId, providerId: 'vercel', grantId: grant.id, expiresAt: null,
        accessToken: encrypted, externalAccountId: teamId,
      });
      return { providerId: 'vercel', grantId: grant.id, resourceAccess: 'read-only' };
    } catch {
      await this.grants.revoke(input.userId, grant.id).catch(() => false);
      throw new Error('vercel_credential_storage_failed');
    }
  }

  async connectNeon(input: {
    userId: string; apiKey: string; orgId?: string;
  }): Promise<ProviderCredentialConnectionResult> {
    const apiKey = requiredSecret(input.apiKey);
    const url = new URL('https://console.neon.tech/api/v2/projects');
    url.searchParams.set('limit', '1');
    if (input.orgId !== undefined) {
      const orgId = requiredSecret(input.orgId, 96);
      if (!/^org-[A-Za-z0-9-]{4,80}$/.test(orgId)) throw new Error('invalid_neon_org_id');
      url.searchParams.set('org_id', orgId);
    }
    const payload = await fetchProviderJson(this.fetcher, url, apiKey);
    if (!Array.isArray(payload.projects)) throw new Error('neon_project_read_permission_required');

    const grant = await this.grants.createPending(input.userId, 'neon', ['projects:read', 'branches:read']);
    try {
      const encrypted = await this.vault.encrypt({
        userId: input.userId, providerId: 'neon', grantId: grant.id,
      }, apiKey);
      await this.grants.activateReplacingProviderGrants({
        userId: input.userId, providerId: 'neon', grantId: grant.id, expiresAt: null,
        accessToken: encrypted, externalAccountId: input.orgId,
      });
      return { providerId: 'neon', grantId: grant.id, resourceAccess: 'read-only' };
    } catch {
      await this.grants.revoke(input.userId, grant.id).catch(() => false);
      throw new Error('neon_credential_storage_failed');
    }
  }
}
