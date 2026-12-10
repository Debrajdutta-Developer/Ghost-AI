import { SignJWT, importPKCS8 } from 'jose';

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface GitHubAppTokenBindings {
  GITHUB_APP_ID?: string;
  GITHUB_APP_INSTALLATION_ID?: string;
  GITHUB_APP_PRIVATE_KEY_PKCS8?: string;
}

type TokenResponse = {
  token?: unknown;
  expires_at?: unknown;
  permissions?: { actions?: unknown; contents?: unknown };
};

/** Mints narrowly scoped, short-lived GitHub App installation tokens inside the Worker. */
export class GitHubAppInstallationTokenProvider {
  private cached: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly bindings: GitHubAppTokenBindings,
    private readonly fetcher: FetchLike = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  async getToken(): Promise<string> {
    if (this.cached && this.cached.expiresAt > this.now() + 60_000) {
      return this.cached.token;
    }

    const appId = this.bindings.GITHUB_APP_ID?.trim() ?? '';
    const installationId = this.bindings.GITHUB_APP_INSTALLATION_ID?.trim() ?? '';
    const pem = this.bindings.GITHUB_APP_PRIVATE_KEY_PKCS8?.trim() ?? '';
    if (!/^\d{1,20}$/.test(appId) || !/^\d{1,20}$/.test(installationId) ||
        !pem.includes('-----BEGIN PRIVATE KEY-----') || !pem.includes('-----END PRIVATE KEY-----')) {
      throw new Error('GitHub App installation credentials are unavailable.');
    }

    const key = await importPKCS8(pem, 'RS256');
    const issuedAt = Math.floor(this.now() / 1000);
    const appJwt = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(appId)
      .setIssuedAt(issuedAt - 60)
      .setExpirationTime(issuedAt + 8 * 60)
      .sign(key);

    const response = await this.fetcher(
      'https://api.github.com/app/installations/' + encodeURIComponent(installationId) + '/access_tokens',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + appJwt,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ permissions: { actions: 'write', contents: 'write' } }),
        redirect: 'error',
      },
    );
    if (!response.ok) throw new Error('GitHub App installation token request failed.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('GitHub App returned an invalid installation token response.');
    }
    const data = payload as TokenResponse;
    if (typeof data.token !== 'string' || data.token.length < 20 || data.token.length > 4096 ||
        typeof data.expires_at !== 'string' || !Number.isFinite(Date.parse(data.expires_at)) ||
        data.permissions?.actions !== 'write' || data.permissions?.contents !== 'write') {
      throw new Error('GitHub App token permissions or expiry are invalid.');
    }
    const expiresAt = Date.parse(data.expires_at);
    if (expiresAt <= this.now() + 60_000) throw new Error('GitHub App installation token is already expiring.');
    this.cached = { token: data.token, expiresAt };
    return data.token;
  }
}
