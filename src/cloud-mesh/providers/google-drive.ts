export interface GoogleOAuthTokenSet {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: string;
  scopes: string[];
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function required(value: string, name: string, max = 4096): string {
  if (!value.trim() || value.length > max) throw new Error('Invalid Google OAuth ' + name + '.');
  return value;
}

function parseScopes(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return [...new Set(value.split(/\s+/).map((scope) => scope.trim()).filter(Boolean))].sort();
}

function parseExpiry(value: unknown, now: number): string {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > 31_536_000) {
    throw new Error('Google OAuth returned an invalid token lifetime.');
  }
  return new Date(now + value * 1000).toISOString();
}

/** Server-only Google OAuth adapter. Keep all tokens inside the Worker credential vault. */
export class GoogleOAuthClient {
  constructor(private readonly fetcher: FetchLike = fetch) {}

  async exchangeCode(input: {
    clientId: string; clientSecret: string; code: string;
    codeVerifier: string; redirectUri: string; now?: number;
  }): Promise<GoogleOAuthTokenSet> {
    const clientId = required(input.clientId, 'client ID', 512);
    const clientSecret = required(input.clientSecret, 'client secret');
    const code = required(input.code, 'authorization code', 2048);
    const verifier = required(input.codeVerifier, 'PKCE verifier', 128);
    const redirect = new URL(input.redirectUri);
    if (redirect.protocol !== 'https:' || redirect.username || redirect.password || redirect.hash) {
      throw new Error('Google OAuth redirect URI must be safe HTTPS.');
    }
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) throw new Error('Invalid Google OAuth PKCE verifier.');
    const response = await this.fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, client_id: clientId, client_secret: clientSecret,
        redirect_uri: redirect.toString(), grant_type: 'authorization_code',
        code_verifier: verifier,
      }).toString(),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Google OAuth code exchange failed.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid Google token response.');
    const data = payload as Record<string, unknown>;
    if (typeof data.error === 'string') throw new Error('Google OAuth rejected the authorization code.');
    if (typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer') {
      throw new Error('Google OAuth returned an unsupported token type.');
    }
    return {
      accessToken: required(typeof data.access_token === 'string' ? data.access_token : '', 'access token'),
      refreshToken: required(typeof data.refresh_token === 'string' ? data.refresh_token : '', 'offline refresh token'),
      accessTokenExpiresAt: parseExpiry(data.expires_in, input.now ?? Date.now()),
      scopes: parseScopes(data.scope),
    };
  }

  async refreshAccessToken(input: {
    clientId: string; clientSecret: string; refreshToken: string; now?: number;
  }): Promise<GoogleOAuthTokenSet> {
    const response = await this.fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: required(input.clientId, 'client ID', 512),
        client_secret: required(input.clientSecret, 'client secret'),
        refresh_token: required(input.refreshToken, 'refresh token'),
        grant_type: 'refresh_token',
      }).toString(),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Google OAuth token refresh failed.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid Google refresh response.');
    const data = payload as Record<string, unknown>;
    if (typeof data.error === 'string') throw new Error('Google OAuth rejected the refresh token.');
    if (typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer') {
      throw new Error('Google OAuth returned an unsupported token type.');
    }
    return {
      accessToken: required(typeof data.access_token === 'string' ? data.access_token : '', 'access token'),
      refreshToken: typeof data.refresh_token === 'string' && data.refresh_token.length <= 4096
        ? data.refresh_token : null,
      accessTokenExpiresAt: parseExpiry(data.expires_in, input.now ?? Date.now()),
      scopes: parseScopes(data.scope),
    };
  }

  async revokeToken(token: string): Promise<void> {
    const accessOrRefreshToken = required(token, 'token');
    const response = await this.fetcher('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: accessOrRefreshToken }).toString(),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Google OAuth token revocation failed.');
  }
}

export interface GoogleDriveBackupResult {
  fileId: string;
  fileName: string;
  modifiedTime: string | null;
}

/** Stores a JSON snapshot as one app-created Drive file, updating it on subsequent backups. */
export class GoogleDriveBackupClient {
  constructor(private readonly fetcher: FetchLike = fetch) {}

  async saveSnapshot(accessToken: string, snapshot: unknown): Promise<GoogleDriveBackupResult> {
    const token = required(accessToken, 'access token');
    const json = JSON.stringify(snapshot);
    if (!json || new TextEncoder().encode(json).byteLength > 1_000_000) {
      throw new Error('Google Drive backup snapshot must be valid JSON under 1 MB.');
    }
    const fileName = 'Ghost AI Cloud-Mesh Backup.json';
    const query = new URLSearchParams({
      q: "name = '" + fileName.replaceAll("'", "\\'") + "' and trashed = false",
      spaces: 'drive',
      pageSize: '10',
      orderBy: 'modifiedTime desc',
      fields: 'files(id,name,modifiedTime)',
    });
    const list = await this.fetcher('https://www.googleapis.com/drive/v3/files?' + query.toString(), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'error',
    });
    if (!list.ok) throw new Error('Google Drive backup lookup failed.');
    const listPayload: unknown = await list.json();
    const files = listPayload && typeof listPayload === 'object'
      ? (listPayload as { files?: unknown }).files : null;
    const existing = Array.isArray(files) ? files.find((item) =>
      item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') as
        { id: string; name?: string; modifiedTime?: string } | undefined : undefined;

    let response: Response;
    if (existing) {
      response = await this.fetcher(
        'https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(existing.id) + '?uploadType=media',
        {
          method: 'PATCH',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: json,
          redirect: 'error',
        },
      );
    } else {
      const boundary = 'ghost-ai-' + crypto.randomUUID();
      const metadata = JSON.stringify({ name: fileName, mimeType: 'application/json' });
      const multipart = '--' + boundary + '\r\n' +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' + metadata + '\r\n' +
        '--' + boundary + '\r\n' +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' + json + '\r\n' +
        '--' + boundary + '--';
      response = await this.fetcher(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary=' + boundary },
          body: multipart,
          redirect: 'error',
        },
      );
    }
    if (!response.ok) throw new Error('Google Drive backup upload failed.');
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || typeof (result as { id?: unknown }).id !== 'string') {
      throw new Error('Google Drive returned an invalid backup file result.');
    }
    const data = result as { id: string; name?: string; modifiedTime?: string };
    return { fileId: data.id, fileName: data.name ?? fileName, modifiedTime: data.modifiedTime ?? null };
  }
}
