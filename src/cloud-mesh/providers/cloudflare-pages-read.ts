import type { ProviderExecutionAdapter } from '../core/provider-execution';
import type { CloudMeshProviderId } from '../core/types';
import { assertOwner, boundedLimit, isRecord, ProviderApiError, requestProviderJson, type ProviderFetch, type ServerCredentialResolver } from './provider-api-utils';

export interface CloudflarePagesProjectSummary {
  id: string | null;
  name: string;
  productionBranch: string | null;
  subdomain: string | null;
  domains: string[];
  framework: string | null;
  latestDeployment: { id: string | null; url: string | null; status: string | null } | null;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 512 ? value : null;
}

function projectSummary(value: unknown): CloudflarePagesProjectSummary | null {
  if (!isRecord(value) || typeof value.name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(value.name)) return null;
  const deployment = isRecord(value.latest_deployment) ? value.latest_deployment : null;
  const stage = deployment && isRecord(deployment.latest_stage) ? deployment.latest_stage : null;
  return {
    id: optionalText(value.id),
    name: value.name,
    productionBranch: optionalText(value.production_branch),
    subdomain: optionalText(value.subdomain),
    domains: Array.isArray(value.domains)
      ? value.domains.filter((item): item is string => typeof item === 'string' && item.length <= 253).slice(0, 20)
      : [],
    framework: optionalText(value.framework),
    latestDeployment: deployment ? {
      id: optionalText(deployment.id),
      url: optionalText(deployment.url),
      status: optionalText(stage?.status),
    } : null,
  };
}

/** Read-only Pages inventory adapter. It intentionally never returns env vars or analytics tokens. */
export class CloudflarePagesReadAdapter implements ProviderExecutionAdapter {
  readonly providerId: CloudMeshProviderId = 'cloudflare';

  constructor(
    private readonly credentials: ServerCredentialResolver,
    private readonly fetcher: ProviderFetch = fetch,
  ) {}

  async execute(input: unknown, context: { userId: string }): Promise<unknown> {
    assertOwner(context.userId);
    if (!isRecord(input) || input.action !== 'pages.projects.list') throw new Error('unsupported_capability_input');
    const accountId = typeof input.accountId === 'string' ? input.accountId : '';
    if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('invalid_account_id');
    const page = boundedLimit(input.page, 1, 100);
    const perPage = boundedLimit(input.perPage, 10, 10);
    let token: string;
    try {
      token = await this.credentials.getAccessToken(context.userId, 'cloudflare');
    } catch {
      throw new ProviderApiError('cloudflare', 'credential_unavailable');
    }
    const url = new URL(`https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`);
    url.searchParams.set('page', String(page));
    url.searchParams.set('per_page', String(perPage));
    const payload = await requestProviderJson({ providerId: 'cloudflare', url, token, fetcher: this.fetcher });
    if (!isRecord(payload) || payload.success !== true || !Array.isArray(payload.result)) {
      throw new ProviderApiError('cloudflare', 'invalid_response');
    }
    const items = payload.result.map(projectSummary).filter((item): item is CloudflarePagesProjectSummary => item !== null);
    const info = isRecord(payload.result_info) ? payload.result_info : {};
    return {
      providerId: 'cloudflare',
      resource: 'pages.projects',
      page,
      perPage,
      totalCount: typeof info.total_count === 'number' && Number.isFinite(info.total_count) ? info.total_count : null,
      items,
    };
  }

  async verify(result: unknown): Promise<boolean> {
    return isRecord(result) && result.providerId === 'cloudflare' &&
      result.resource === 'pages.projects' && Array.isArray(result.items) &&
      result.items.every((item) => isRecord(item) && typeof item.name === 'string');
  }
}
