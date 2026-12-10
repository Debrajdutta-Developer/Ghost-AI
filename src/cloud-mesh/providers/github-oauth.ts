export interface GitHubOAuthTokenSet {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  scopes: string[];
}

export interface GitHubAccountIdentity {
  id: number;
  login: string;
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function requiredSecret(value: string, name: string, maxLength = 4096): string {
  if (!value.trim() || value.length > maxLength) throw new Error(`Invalid GitHub OAuth ${name}.`);
  return value;
}

function parseExpiry(seconds: unknown, now: number): string | null {
  if (seconds === undefined || seconds === null) return null;
  if (typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 31_536_000) {
    throw new Error('GitHub OAuth returned an invalid token lifetime.');
  }
  return new Date(now + seconds * 1000).toISOString();
}

function parseScopes(value: unknown): string[] {
  if (typeof value !== 'string') throw new Error('GitHub OAuth returned invalid scopes.');
  return [...new Set(value.split(/[ ,]+/).map((scope) => scope.trim()).filter(Boolean))].sort();
}

/** Server-only GitHub OAuth code exchange. Never call this from a browser or log its result. */
export class GitHubOAuthClient {
  constructor(private readonly fetcher: FetchLike = fetch) {}

  async exchangeCode(input: {
    clientId: string;
    clientSecret: string;
    code: string;
    codeVerifier: string;
    redirectUri: string;
    now?: number;
  }): Promise<GitHubOAuthTokenSet> {
    const clientId = requiredSecret(input.clientId, 'client ID', 512);
    const clientSecret = requiredSecret(input.clientSecret, 'client secret');
    const code = requiredSecret(input.code, 'authorization code', 2048);
    const codeVerifier = requiredSecret(input.codeVerifier, 'PKCE verifier', 128);
    const redirect = new URL(input.redirectUri);
    if (redirect.protocol !== 'https:' || redirect.username || redirect.password || redirect.hash) {
      throw new Error('GitHub OAuth redirect URI must be safe HTTPS.');
    }
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(codeVerifier)) {
      throw new Error('Invalid GitHub OAuth PKCE verifier.');
    }

    const response = await this.fetcher('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Ghost-AI-Cloud-Mesh',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirect.toString(),
      }).toString(),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('GitHub OAuth token exchange failed.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('GitHub OAuth returned an invalid token response.');
    }
    const data = payload as Record<string, unknown>;
    if (typeof data.error === 'string') throw new Error('GitHub OAuth rejected the authorization code.');
    const accessToken = requiredSecret(typeof data.access_token === 'string' ? data.access_token : '', 'access token');
    if (typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer') {
      throw new Error('GitHub OAuth returned an unsupported token type.');
    }
    const refreshToken = data.refresh_token === undefined || data.refresh_token === null
      ? null
      : requiredSecret(typeof data.refresh_token === 'string' ? data.refresh_token : '', 'refresh token');
    const now = input.now ?? Date.now();
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: parseExpiry(data.expires_in, now),
      refreshTokenExpiresAt: parseExpiry(data.refresh_token_expires_in, now),
      scopes: parseScopes(data.scope),
    };
  }

  async refreshAccessToken(input: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
    now?: number;
  }): Promise<GitHubOAuthTokenSet> {
    const clientId = requiredSecret(input.clientId, 'client ID', 512);
    const clientSecret = requiredSecret(input.clientSecret, 'client secret');
    const refreshToken = requiredSecret(input.refreshToken, 'refresh token');
    const response = await this.fetcher('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Ghost-AI-Cloud-Mesh',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }).toString(),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('GitHub OAuth token refresh failed.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('GitHub OAuth returned an invalid refresh response.');
    }
    const data = payload as Record<string, unknown>;
    if (typeof data.error === 'string') throw new Error('GitHub OAuth rejected the refresh token.');
    const accessToken = requiredSecret(typeof data.access_token === 'string' ? data.access_token : '', 'access token');
    const nextRefreshToken = requiredSecret(
      typeof data.refresh_token === 'string' ? data.refresh_token : '',
      'rotated refresh token',
    );
    if (typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer') {
      throw new Error('GitHub OAuth returned an unsupported token type.');
    }
    const now = input.now ?? Date.now();
    return {
      accessToken,
      refreshToken: nextRefreshToken,
      accessTokenExpiresAt: parseExpiry(data.expires_in, now),
      refreshTokenExpiresAt: parseExpiry(data.refresh_token_expires_in, now),
      scopes: parseScopes(data.scope),
    };
  }

  async revokeGrant(input: {
    clientId: string;
    clientSecret: string;
    accessToken: string;
  }): Promise<void> {
    const clientId = requiredSecret(input.clientId, 'client ID', 512);
    const clientSecret = requiredSecret(input.clientSecret, 'client secret');
    const accessToken = requiredSecret(input.accessToken, 'access token');
    const basic = btoa(clientId + ':' + clientSecret);
    const response = await this.fetcher(
      'https://api.github.com/applications/' + encodeURIComponent(clientId) + '/grant',
      {
        method: 'DELETE',
        headers: {
          Authorization: 'Basic ' + basic,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          'User-Agent': 'Ghost-AI-Cloud-Mesh',
        },
        body: JSON.stringify({ access_token: accessToken }),
        redirect: 'error',
      },
    );
    if (!response.ok && response.status !== 404) {
      throw new Error('GitHub OAuth grant revocation failed.');
    }
  }
  async getAccountIdentity(accessToken: string): Promise<GitHubAccountIdentity> {
    const token = requiredSecret(accessToken, 'access token');
    const response = await this.fetcher('https://api.github.com/user', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'Ghost-AI-Cloud-Mesh',
      },
      redirect: 'error',
    });
    if (!response.ok) throw new Error('GitHub account identity verification failed.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('GitHub returned an invalid account identity.');
    }
    const data = payload as Record<string, unknown>;
    if (!Number.isSafeInteger(data.id) || (data.id as number) <= 0 ||
        typeof data.login !== 'string' || !/^[A-Za-z0-9-]{1,39}$/.test(data.login)) {
      throw new Error('GitHub returned an invalid account identity.');
    }
    return { id: data.id as number, login: data.login };
  }
}
