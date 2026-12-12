import type { ProviderExecutionAdapter } from '../core/provider-execution';
import type { CloudMeshProviderId } from '../core/types';
import { assertOwner, isRecord, ProviderApiError, requestProviderJson, type ProviderFetch, type ServerCredentialResolver } from './provider-api-utils';

export interface GitHubUserProfile {
  id: number;
  login: string;
  name: string | null;
  bio: string | null;
  company: string | null;
  location: string | null;
  publicRepos: number;
  followers: number;
  htmlUrl: string;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 512 ? value : null;
}

/** Uses only the read:user OAuth grant; never accesses repositories or write APIs. */
export class GitHubUserReadAdapter implements ProviderExecutionAdapter {
  readonly providerId: CloudMeshProviderId = 'github';

  constructor(
    private readonly credentials: ServerCredentialResolver,
    private readonly fetcher: ProviderFetch = fetch,
  ) {}

  async execute(input: unknown, context: { userId: string }): Promise<unknown> {
    assertOwner(context.userId);
    if (!isRecord(input) || input.action !== 'user.profile.read') {
      throw new Error('unsupported_capability_input');
    }
    let token: string;
    try {
      token = await this.credentials.getAccessToken(context.userId, 'github');
    } catch {
      throw new ProviderApiError('github', 'credential_unavailable');
    }
    const payload = await requestProviderJson({
      providerId: 'github',
      url: new URL('https://api.github.com/user'),
      token,
      fetcher: this.fetcher,
      headers: { 'User-Agent': 'Ghost-AI-Cloud-Mesh', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (!isRecord(payload) || !Number.isSafeInteger(payload.id) ||
        typeof payload.login !== 'string' || !/^[A-Za-z0-9-]{1,39}$/.test(payload.login) ||
        typeof payload.html_url !== 'string' || !payload.html_url.startsWith('https://github.com/')) {
      throw new ProviderApiError('github', 'invalid_response');
    }
    return {
      providerId: 'github',
      resource: 'user-profile',
      profile: {
        id: payload.id as number,
        login: payload.login,
        name: optionalText(payload.name),
        bio: optionalText(payload.bio),
        company: optionalText(payload.company),
        location: optionalText(payload.location),
        publicRepos: Number.isSafeInteger(payload.public_repos) && Number(payload.public_repos) >= 0 ? Number(payload.public_repos) : 0,
        followers: Number.isSafeInteger(payload.followers) && Number(payload.followers) >= 0 ? Number(payload.followers) : 0,
        htmlUrl: payload.html_url,
      } satisfies GitHubUserProfile,
    };
  }

  async verify(result: unknown): Promise<boolean> {
    if (!isRecord(result) || result.providerId !== 'github' || result.resource !== 'user-profile' ||
        !isRecord(result.profile)) return false;
    return Number.isSafeInteger(result.profile.id) &&
      typeof result.profile.login === 'string' &&
      /^[A-Za-z0-9-]{1,39}$/.test(result.profile.login) &&
      typeof result.profile.htmlUrl === 'string' &&
      result.profile.htmlUrl.startsWith('https://github.com/');
  }
}
