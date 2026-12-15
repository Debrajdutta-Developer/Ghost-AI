import type { ProviderExecutionAdapter } from '../core/provider-execution';
import type { CloudMeshProviderId } from '../core/types';
import {
  assertOwner, boundedLimit, isRecord, ProviderApiError, requestProviderJson,
  type ProviderFetch, type ServerCredentialResolver,
} from './provider-api-utils';

export interface RenderServiceSummary {
  id: string;
  name: string;
  type: string | null;
  region: string | null;
  url: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  suspended: boolean;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 512 ? value : null;
}

function serviceSummary(value: unknown): RenderServiceSummary | null {
  if (!isRecord(value)) return null;
  const service = isRecord(value.service) ? value.service : value;
  if (typeof service.id !== 'string' || !/^[A-Za-z0-9_-]{3,128}$/.test(service.id) ||
      typeof service.name !== 'string' || service.name.length > 128) return null;
  const details = isRecord(service.serviceDetails) ? service.serviceDetails : {};
  return {
    id: service.id,
    name: service.name,
    type: optionalText(service.type),
    region: optionalText(service.region),
    url: optionalText(details.url) ?? optionalText(service.url),
    createdAt: optionalText(service.createdAt),
    updatedAt: optionalText(service.updatedAt),
    suspended: Boolean(service.suspendedAt || service.suspended === true),
  };
}

/** Read-only Render inventory adapter. It never reads or returns environment variables. */
export class RenderServicesReadAdapter implements ProviderExecutionAdapter {
  readonly providerId: CloudMeshProviderId = 'render';

  constructor(
    private readonly credentials: ServerCredentialResolver,
    private readonly fetcher: ProviderFetch = fetch,
  ) {}

  async execute(input: unknown, context: { userId: string }): Promise<unknown> {
    assertOwner(context.userId);
    if (!isRecord(input) || input.action !== 'services.list') {
      throw new Error('unsupported_capability_input');
    }
    const limit = boundedLimit(input.limit, 10, 10);
    let token: string;
    try {
      token = await this.credentials.getAccessToken(context.userId, 'render');
    } catch {
      throw new ProviderApiError('render', 'credential_unavailable');
    }
    const url = new URL('https://api.render.com/v1/services');
    url.searchParams.set('limit', String(limit));
    const payload = await requestProviderJson({
      providerId: 'render', url, token, fetcher: this.fetcher,
    });
    if (!Array.isArray(payload)) throw new ProviderApiError('render', 'invalid_response');
    const items = payload.map(serviceSummary)
      .filter((item): item is RenderServiceSummary => item !== null);
    return { providerId: 'render', resource: 'services', limit, items };
  }

  async verify(result: unknown): Promise<boolean> {
    return isRecord(result) && result.providerId === 'render' &&
      result.resource === 'services' && Array.isArray(result.items) &&
      result.items.every((item) => isRecord(item) && typeof item.id === 'string' &&
        typeof item.name === 'string' && !('envVars' in item) && !('env' in item));
  }
}
