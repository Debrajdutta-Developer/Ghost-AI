import type { ProviderExecutionAdapter } from '../core/provider-execution';
import type { CloudMeshProviderId } from '../core/types';
import { assertOwner, boundedLimit, isRecord, ProviderApiError, requestProviderJson, type ProviderFetch, type ServerCredentialResolver } from './provider-api-utils';

export interface GoogleDriveBackupSummary {
  id: string;
  name: string;
  mimeType: 'application/json';
  createdTime: string | null;
  modifiedTime: string | null;
}

/** Lists only Ghost AI backup files tagged to the authenticated owner; it never writes or deletes. */
export class GoogleDriveReadAdapter implements ProviderExecutionAdapter {
  readonly providerId: CloudMeshProviderId = 'google-drive';

  constructor(
    private readonly credentials: ServerCredentialResolver,
    private readonly fetcher: ProviderFetch = fetch,
  ) {}

  async execute(input: unknown, context: { userId: string }): Promise<unknown> {
    assertOwner(context.userId);
    if (!isRecord(input) || input.action !== 'backups.list') {
      throw new Error('unsupported_capability_input');
    }
    const limit = boundedLimit(input.limit, 10, 25);
    let token: string;
    try {
      token = await this.credentials.getAccessToken(context.userId, 'google-drive');
    } catch {
      throw new ProviderApiError('google-drive', 'credential_unavailable');
    }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(context.userId));
    const ownerHash = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const query = new URLSearchParams({
      q: "appProperties has { key='ghostAiBackup' and value='true' } and appProperties has { key='ownerHash' and value='" + ownerHash + "' } and trashed = false",
      spaces: 'drive',
      pageSize: String(limit),
      orderBy: 'createdTime desc',
      fields: 'files(id,name,mimeType,createdTime,modifiedTime,trashed,appProperties)',
    });
    const payload = await requestProviderJson({
      providerId: 'google-drive',
      url: new URL('https://www.googleapis.com/drive/v3/files?' + query.toString()),
      token,
      fetcher: this.fetcher,
    });
    if (!isRecord(payload) || !Array.isArray(payload.files)) {
      throw new ProviderApiError('google-drive', 'invalid_response');
    }
    const items = payload.files.flatMap((value): GoogleDriveBackupSummary[] => {
      if (!isRecord(value) || typeof value.id !== 'string' ||
          !/^[A-Za-z0-9_-]{10,256}$/.test(value.id) ||
          typeof value.name !== 'string' || !value.name.startsWith('Ghost AI Cloud-Mesh Backup ') ||
          value.mimeType !== 'application/json' || value.trashed === true ||
          !isRecord(value.appProperties) || value.appProperties.ghostAiBackup !== 'true' ||
          value.appProperties.ownerHash !== ownerHash) return [];
      return [{
        id: value.id,
        name: value.name.slice(0, 240),
        mimeType: 'application/json',
        createdTime: typeof value.createdTime === 'string' ? value.createdTime.slice(0, 64) : null,
        modifiedTime: typeof value.modifiedTime === 'string' ? value.modifiedTime.slice(0, 64) : null,
      }];
    }).slice(0, limit);
    return { providerId: 'google-drive', resource: 'backups', items };
  }

  async verify(result: unknown): Promise<boolean> {
    return isRecord(result) && result.providerId === 'google-drive' &&
      result.resource === 'backups' && Array.isArray(result.items) &&
      result.items.every((item) => isRecord(item) &&
        typeof item.id === 'string' && typeof item.name === 'string' &&
        item.mimeType === 'application/json');
  }
}
