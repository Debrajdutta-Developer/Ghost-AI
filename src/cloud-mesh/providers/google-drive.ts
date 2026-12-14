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

function ownerBindingHash(value: string): Promise<string> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)).then((digest) =>
    Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join(''));
}

export interface GoogleDriveBackupResult {
  fileId: string;
  fileName: string;
  modifiedTime: string | null;
}

/** Stores a JSON snapshot as one app-created Drive file, updating it on subsequent backups. */
export class GoogleDriveBackupClient {
  constructor(private readonly fetcher: FetchLike = fetch) {}

  /**
   * Creates a versioned owner-bound backup and retains only the newest N files.
   * The file is tagged with private Drive appProperties for safe restore validation.
   */
  async saveVersionedSnapshot(
    accessToken: string,
    snapshot: unknown,
    keep = 5,
  ): Promise<GoogleDriveBackupResult & { retainedCount: number; retentionPruned: boolean }> {
    const token = required(accessToken, 'access token');
    if (!Number.isInteger(keep) || keep < 1 || keep > 10) throw new Error('Invalid backup retention count.');
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) ||
        typeof (snapshot as { ownerUserId?: unknown }).ownerUserId !== 'string') {
      throw new Error('Backup snapshot must contain an owner binding.');
    }
    const ownerUserId = (snapshot as { ownerUserId: string }).ownerUserId;
    const ownerHash = await ownerBindingHash(ownerUserId);
    const json = JSON.stringify(snapshot);
    if (!json || new TextEncoder().encode(json).byteLength > 1_000_000) {
      throw new Error('Google Drive backup snapshot must be valid JSON under 1 MB.');
    }
    const exportedAt = typeof (snapshot as { exportedAt?: unknown }).exportedAt === 'string'
      ? (snapshot as { exportedAt: string }).exportedAt : new Date().toISOString();
    const stamp = new Date(exportedAt);
    if (!Number.isFinite(stamp.getTime())) throw new Error('Backup export timestamp is invalid.');
    const fileName = 'Ghost AI Cloud-Mesh Backup ' +
      stamp.toISOString().replace(/[:.]/g, '-') + ' ' + crypto.randomUUID().slice(0, 8) + '.json';
    const boundary = 'ghost-ai-' + crypto.randomUUID();
    const metadata = JSON.stringify({
      name: fileName,
      mimeType: 'application/json',
      appProperties: { ghostAiBackup: 'true', ownerHash },
    });
    const multipart = '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' + metadata + '\r\n' +
      '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' + json + '\r\n' +
      '--' + boundary + '--';
    const uploaded = await this.fetcher(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: multipart,
        redirect: 'error',
      },
    );
    if (!uploaded.ok) throw new Error('Google Drive backup upload failed.');
    const uploadedPayload: unknown = await uploaded.json();
    if (!uploadedPayload || typeof uploadedPayload !== 'object' ||
        typeof (uploadedPayload as { id?: unknown }).id !== 'string') {
      throw new Error('Google Drive returned an invalid backup file result.');
    }
    const uploadedFile = uploadedPayload as { id: string; name?: string; modifiedTime?: string };
    const query = new URLSearchParams({
      q: "name contains 'Ghost AI Cloud-Mesh Backup ' and trashed = false",
      spaces: 'drive',
      pageSize: '100',
      orderBy: 'createdTime desc',
      fields: 'files(id,name,createdTime,modifiedTime,appProperties)',
    });
    const listed = await this.fetcher('https://www.googleapis.com/drive/v3/files?' + query.toString(), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'error',
    });
    if (!listed.ok) {
      return { fileId: uploadedFile.id, fileName: uploadedFile.name ?? fileName,
        modifiedTime: uploadedFile.modifiedTime ?? null, retainedCount: 1, retentionPruned: false };
    }
    const listPayload: unknown = await listed.json();
    const allFiles = listPayload && typeof listPayload === 'object' &&
      Array.isArray((listPayload as { files?: unknown }).files)
      ? (listPayload as { files: unknown[] }).files : [];
    const owned = allFiles.filter((item): item is { id: string; name: string } => {
      if (!item || typeof item !== 'object') return false;
      const file = item as { id?: unknown; name?: unknown; appProperties?: unknown };
      const props = file.appProperties && typeof file.appProperties === 'object'
        ? file.appProperties as Record<string, unknown> : {};
      return typeof file.id === 'string' && typeof file.name === 'string' &&
        file.name.startsWith('Ghost AI Cloud-Mesh Backup ') &&
        props.ghostAiBackup === 'true' && props.ownerHash === ownerHash;
    });
    if (!owned.some((file) => file.id === uploadedFile.id)) {
      owned.unshift({ id: uploadedFile.id, name: uploadedFile.name ?? fileName });
    }
    const ordered = owned.sort((a, b) => {
      if (a.id === uploadedFile.id) return -1;
      if (b.id === uploadedFile.id) return 1;
      return 0;
    });
    const excess = ordered.slice(keep);
    const deletions = await Promise.all(excess.map(async (file) => {
      try {
        const response = await this.fetcher(
          'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file.id),
          { method: 'DELETE', headers: { Authorization: 'Bearer ' + token }, redirect: 'error' },
        );
        return response.ok || response.status === 404;
      } catch {
        return false;
      }
    }));
    return {
      fileId: uploadedFile.id,
      fileName: uploadedFile.name ?? fileName,
      modifiedTime: uploadedFile.modifiedTime ?? null,
      retainedCount: ordered.length - deletions.filter(Boolean).length,
      retentionPruned: deletions.every(Boolean),
    };
  }

  /** Reads only a Ghost AI backup created by this OAuth application and bound to this owner. */
  async readOwnedSnapshot(accessToken: string, fileId: string, expectedOwnerId: string): Promise<unknown> {
    const token = required(accessToken, 'access token');
    if (!/^[A-Za-z0-9_-]{10,256}$/.test(fileId) || !expectedOwnerId.trim() || expectedOwnerId.length > 256) {
      throw new Error('Invalid backup file reference.');
    }
    const metadataResponse = await this.fetcher(
      'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) +
        '?fields=id,name,mimeType,appProperties,trashed',
      { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, redirect: 'error' },
    );
    if (!metadataResponse.ok) throw new Error('Google Drive backup metadata lookup failed.');
    const metadata: unknown = await metadataResponse.json();
    if (!metadata || typeof metadata !== 'object') throw new Error('Invalid Google Drive backup metadata.');
    const file = metadata as { id?: unknown; name?: unknown; mimeType?: unknown; trashed?: unknown; appProperties?: unknown };
    const props = file.appProperties && typeof file.appProperties === 'object'
      ? file.appProperties as Record<string, unknown> : {};
    const expectedOwnerHash = await ownerBindingHash(expectedOwnerId);
    if (file.id !== fileId || typeof file.name !== 'string' ||
        !file.name.startsWith('Ghost AI Cloud-Mesh Backup ') || file.mimeType !== 'application/json' ||
        file.trashed === true || props.ghostAiBackup !== 'true' || props.ownerHash !== expectedOwnerHash) {
      throw new Error('Google Drive file is not an owner-bound Ghost AI backup.');
    }
    const mediaResponse = await this.fetcher(
      'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media',
      { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, redirect: 'error' },
    );
    if (!mediaResponse.ok) throw new Error('Google Drive backup download failed.');
    const content = await mediaResponse.text();
    if (new TextEncoder().encode(content).byteLength > 1_000_000) {
      throw new Error('Google Drive backup exceeds the restore validation size limit.');
    }
    try {
      return JSON.parse(content) as unknown;
    } catch {
      throw new Error('Google Drive backup is not valid JSON.');
    }
  }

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
