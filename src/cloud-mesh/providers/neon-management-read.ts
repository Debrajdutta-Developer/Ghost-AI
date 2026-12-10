import type { ProviderExecutionAdapter } from '../core/provider-execution';
import type { CloudMeshProviderId } from '../core/types';
import { assertOwner, boundedLimit, isRecord, ProviderApiError, requestProviderJson, type ProviderFetch, type ServerCredentialResolver } from './provider-api-utils';

export interface NeonProjectSummary {
  id: string;
  name: string | null;
  regionId: string | null;
  createdAt: string | null;
  branchCount: number | null;
}
export interface NeonBranchSummary {
  id: string;
  name: string | null;
  projectId: string;
  parentId: string | null;
  primary: boolean;
  createdAt: string | null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 512 ? value : null;
}

function projectSummary(value: unknown): NeonProjectSummary | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[a-z0-9-]{3,64}$/.test(value.id)) return null;
  return {
    id: value.id,
    name: textOrNull(value.name),
    regionId: textOrNull(value.region_id),
    createdAt: textOrNull(value.created_at),
    branchCount: typeof value.branch_count === 'number' && Number.isFinite(value.branch_count) ? value.branch_count : null,
  };
}

function branchSummary(value: unknown, projectId: string): NeonBranchSummary | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[a-z0-9-]{3,64}$/.test(value.id)) return null;
  return {
    id: value.id,
    name: textOrNull(value.name),
    projectId,
    parentId: textOrNull(value.parent_id),
    primary: value.primary === true,
    createdAt: textOrNull(value.created_at),
  };
}

/** Read-only Neon inventory adapter. Database connection strings and credentials are never returned. */
export class NeonManagementReadAdapter implements ProviderExecutionAdapter {
  readonly providerId: CloudMeshProviderId = 'neon';

  constructor(
    private readonly credentials: ServerCredentialResolver,
    private readonly fetcher: ProviderFetch = fetch,
  ) {}

  async execute(input: unknown, context: { userId: string }): Promise<unknown> {
    assertOwner(context.userId);
    if (!isRecord(input)) throw new Error('unsupported_capability_input');
    const action = input.action;
    const limit = boundedLimit(input.limit, 20, 50);
    let token: string;
    try {
      token = await this.credentials.getAccessToken(context.userId, 'neon');
    } catch {
      throw new ProviderApiError('neon', 'credential_unavailable');
    }

    const url = new URL('https://console.neon.tech/api/v2/projects');
    if (action === 'projects.list') {
      url.searchParams.set('limit', String(limit));
      if (input.orgId !== undefined) {
        if (typeof input.orgId !== 'string' || !/^org-[A-Za-z0-9-]{4,80}$/.test(input.orgId)) throw new Error('invalid_org_id');
        url.searchParams.set('org_id', input.orgId);
      }
      const payload = await requestProviderJson({ providerId: 'neon', url, token, fetcher: this.fetcher });
      if (!isRecord(payload) || !Array.isArray(payload.projects)) throw new ProviderApiError('neon', 'invalid_response');
      return {
        providerId: 'neon',
        resource: 'projects',
        items: payload.projects.map(projectSummary).filter((item): item is NeonProjectSummary => item !== null).slice(0, limit),
      };
    }

    if (action === 'branches.list') {
      const projectId = typeof input.projectId === 'string' ? input.projectId : '';
      if (!/^[a-z0-9-]{3,64}$/.test(projectId)) throw new Error('invalid_project_id');
      url.pathname += `/${encodeURIComponent(projectId)}/branches`;
      url.searchParams.set('limit', String(limit));
      const payload = await requestProviderJson({ providerId: 'neon', url, token, fetcher: this.fetcher });
      if (!isRecord(payload) || !Array.isArray(payload.branches)) throw new ProviderApiError('neon', 'invalid_response');
      return {
        providerId: 'neon',
        resource: 'branches',
        projectId,
        items: payload.branches.map((item) => branchSummary(item, projectId)).filter((item): item is NeonBranchSummary => item !== null).slice(0, limit),
      };
    }
    throw new Error('unsupported_capability_input');
  }

  async verify(result: unknown): Promise<boolean> {
    return isRecord(result) && result.providerId === 'neon' &&
      (result.resource === 'projects' || result.resource === 'branches') &&
      Array.isArray(result.items);
  }
}
