import type { CloudMeshProviderId } from '../core/types';
import type { PostgresProviderGrantRepository } from '../db/postgres-provider-grant-repository';
import type { EncryptedCredentialVault } from '../security/credential-vault';
import type { ServerCredentialResolver } from './provider-api-utils';

/** Resolves only the authenticated owner's active grant and decrypts its access token in memory. */
export class PostgresVaultCredentialResolver implements ServerCredentialResolver {
  constructor(
    private readonly grants: Pick<PostgresProviderGrantRepository, 'findActiveByProvider' | 'getCredential'>,
    private readonly vault: Pick<EncryptedCredentialVault, 'decrypt'>,
  ) {}

  async getAccessToken(userId: string, providerId: CloudMeshProviderId): Promise<string> {
    if (!userId.trim() || userId.length > 256) throw new Error('Invalid owner identity.');
    const grant = await this.grants.findActiveByProvider(userId, providerId);
    if (!grant || grant.status !== 'active' || grant.userId !== userId) {
      throw new Error('Active provider grant is unavailable.');
    }
    if (grant.expiresAt) {
      const expiresAt = Date.parse(grant.expiresAt);
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        throw new Error('Provider grant has expired or has an invalid expiry.');
      }
    }
    const credential = await this.grants.getCredential(userId, grant.id, 'access_token');
    if (!credential) throw new Error('Provider access credential is unavailable.');
    const token = await this.vault.decrypt({ userId, providerId, grantId: grant.id }, credential);
    if (!token || token.length > 16_384 || /[\r\n]/.test(token)) {
      throw new Error('Provider access credential is invalid.');
    }
    return token;
  }
}
