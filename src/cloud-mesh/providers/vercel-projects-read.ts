import type { ProviderExecutionAdapter } from '../core/provider-execution';
import type { CloudMeshProviderId } from '../core/types';
import {
  assertOwner, boundedLimit, isRecord, ProviderApiError, requestProviderJson,
  type ProviderFetch, type ServerCredentialResolver,
} from './provider-api-utils';

export interface VercelProjectSummary {
  id: string;
  name: string;
  framework: string | null;
  createdAt: number | null;
  updatedAt: number | null;
  productionUrl: string | null;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 512 ? value : null;
}

function projectSummary(value: unknown): VercelProjectSummary | null {
  if (!isRecord(value) || typeof value.id !== 'string' ||
      !/^[A-Za-z0-9_-]{3,128}$/.test(value.id) ||
      typeof value.name !== 'string' || value.name.length > 128) return null;
  const targets = isRecord(value.targets) ? value.targets : {};
  const production = isRecord(targets.production) ? targets.production : {};
  const productionUrl = optionalText(production.url);
  return {
    id: value.id,
    name: value.name,
    framework: optionalText(value.framework),
    createdAt: typeof value.createdAt === 'number' && Number.isFinite(value.createdAt) ? value.createdAt : null,
    updatedAt: typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) ? value.updatedAt : null,
    productionUrl: productionUrl && !productionUrl.includes('/') ? productionUrl : productionUrl,
  };
}

/** Read-only Vercel project inventory adapter. Deployment secrets and env values are never returned. */
export class VercelProjectsReadAdapter implements ProviderExecutionAdapter {
  readonly providerId: CloudMeshProviderId = 'vercel';

  constructor(
    private readonly credentials: ServerCredentialResolver,
    private readonly fetcher: ProviderFetch = fetch,
  ) {}

  async execute(input: unknown, context: { userId: string }): Promise<unknown> {
    assertOwner(context.userId);
    if (!isRecord(input) || input.action !== 'projects.list') {
      throw new Error('unsupported_capability_input');
    }
    const limit = boundedLimit(input.limit, 10, 20);
    const url = new URL('https://api.vercel.com/v10/projects');
    url.searchParams.set('limit', String(limit));
    if (input.teamId !== undefined) {
      if (typeof input.teamId !== 'string' || !/^[A-Za-z0-9_-]{3,128}$/.test(input.teamId)) {
        throw new Error('invalid_vercel_team_id');
      }
      url.searchParams.set('teamId', input.teamId);
    }
    let token: string;
    try {
      token = await this.credentials.getAccessToken(context.userId, 'vercel');
    } catch {
      throw new ProviderApiError('vercel', 'credential_unavailable');
    }
    const payload = await requestProviderJson({
      providerId: 'vercel', url, token, fetcher: this.fetcher,
    });
    if (!isRecord(payload) || !Array.isArray(payload.projects)) {
      throw new ProviderApiError('vercel', 'invalid_response');
    }
    const items = payload.projects.map(projectSummary)
      .filter((item): item is VercelProjectSummary => item !== null);
    return { providerId: 'vercel', resource: 'projects', limit, items };
  }

  async verify(result: unknown): Promise<boolean> {
    return isRecord(result) && result.providerId === 'vercel' &&
      result.resource === 'projects' && Array.isArray(result.items) &&
      result.items.every((item) => isRecord(item) && typeof item.id === 'string' &&
        typeof item.name === 'string' && !('env' in item) && !('environmentVariables' in item));
  }
}
