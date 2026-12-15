import { Client } from 'pg';
import type { EncryptedCredential } from '../security/credential-vault';

export type ProviderId = 'github' | 'cloudflare' | 'google-drive' | 'neon' | 'render' | 'vercel';
export type ProviderGrantStatus = 'pending' | 'active' | 'expired' | 'revoked' | 'error';
export type CredentialKind = 'access_token' | 'refresh_token';

export interface ProviderGrant {
  id: string;
  userId: string;
  providerId: ProviderId;
  scopes: string[];
  status: ProviderGrantStatus;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  externalAccountId: string | null;
  externalAccountLogin: string | null;
}

type Row = {
  id: string; user_id: string; provider_id: ProviderId; scopes: string[];
  status: ProviderGrantStatus; expires_at: Date | string | null;
  created_at: Date | string; updated_at: Date | string;
  external_account_id: string | null; external_account_login: string | null;
};
type CredentialRow = {
  id: string; user_id: string; provider_grant_id: string; credential_kind: CredentialKind;
  algorithm: 'A256GCM-ENVELOPE'; key_version: number; ciphertext: string; nonce: string;
  wrapped_data_key: string; wrapping_nonce: string;
};
type QueryResult<RowType> = { rows: RowType[] };
interface PgClientLike {
  connect(): Promise<void>;
  query<RowType = Row>(sql: string, values?: unknown[]): Promise<QueryResult<RowType>>;
  end(): Promise<void>;
}
type ClientFactory = (connectionString: string) => PgClientLike;

const PROVIDERS = new Set<ProviderId>(['github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel']);
const iso = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Database returned an invalid timestamp.');
  return date.toISOString();
};
const toGrant = (row: Row): ProviderGrant => ({
  id: row.id, userId: row.user_id, providerId: row.provider_id, scopes: row.scopes,
  status: row.status, expiresAt: row.expires_at ? iso(row.expires_at) : null,
  createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
  externalAccountId: row.external_account_id ?? null,
  externalAccountLogin: row.external_account_login ?? null,
});

/** Owner-scoped Neon repository; all SQL executes inside a transaction-local RLS identity. */
export class PostgresProviderGrantRepository {
  constructor(private readonly connectionString: string, private readonly createClient: ClientFactory =
    (connection) => new Client({ connectionString: connection, connectionTimeoutMillis: 5000 }) as unknown as PgClientLike) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async createPending(userId: string, providerId: ProviderId, scopes: string[]): Promise<ProviderGrant> {
    this.validateUser(userId);
    if (!PROVIDERS.has(providerId)) throw new Error('Unknown provider.');
    const cleanScopes = [...new Set(scopes.map((scope) => scope.trim()).filter(Boolean))];
    if (cleanScopes.length > 64 || cleanScopes.some((scope) => scope.length > 256)) throw new Error('Invalid provider scopes.');
    return this.transaction(userId, async (client) => {
      const result = await client.query<Row>(
        `INSERT INTO cloud_mesh.provider_grants (user_id, provider_id, scopes, status)
         VALUES ($1, $2, $3, 'pending') RETURNING *`, [userId, providerId, cleanScopes]);
      if (!result.rows[0]) throw new Error('Provider grant insert returned no row.');
      return toGrant(result.rows[0]);
    });
  }

  async get(userId: string, grantId: string): Promise<ProviderGrant | null> {
    this.validateUser(userId);
    return this.transaction(userId, async (client) => {
      const result = await client.query<Row>(
        'SELECT * FROM cloud_mesh.provider_grants WHERE id = $1 AND user_id = $2 LIMIT 1', [grantId, userId]);
      return result.rows[0] ? toGrant(result.rows[0]) : null;
    });
  }

  async activateWithCredentials(input: {
    userId: string; grantId: string; expiresAt: string | null;
    accessToken: EncryptedCredential; refreshToken?: EncryptedCredential;
    externalAccountId?: string; externalAccountLogin?: string;
  }): Promise<ProviderGrant> {
    this.validateUser(input.userId);
    if (input.expiresAt && Number.isNaN(Date.parse(input.expiresAt))) throw new Error('Invalid grant expiry.');
    return this.transaction(input.userId, async (client) => {
      const selected = await client.query<Row>(
        'SELECT * FROM cloud_mesh.provider_grants WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [input.grantId, input.userId]);
      const grant = selected.rows[0];
      if (!grant || grant.status === 'revoked') throw new Error('Provider grant is unavailable or revoked.');
      if (input.expiresAt && Date.parse(input.expiresAt) <= Date.now()) throw new Error('Provider grant expiry must be in the future.');
      await this.saveCredential(client, input.userId, input.grantId, 'access_token', input.accessToken);
      if (input.refreshToken) await this.saveCredential(client, input.userId, input.grantId, 'refresh_token', input.refreshToken);
      const updated = await client.query<Row>(
        `UPDATE cloud_mesh.provider_grants SET status = 'active', expires_at = $3::timestamptz,
         external_account_id = $4, external_account_login = $5,
         updated_at = now() WHERE id = $1 AND user_id = $2 AND status <> 'revoked' RETURNING *`,
        [input.grantId, input.userId, input.expiresAt,
          input.externalAccountId ?? null, input.externalAccountLogin ?? null]);
      if (!updated.rows[0]) throw new Error('Provider grant activation failed.');
      return toGrant(updated.rows[0]);
    });
  }

  /**
   * Atomically activates a newly verified credential and revokes every older active
   * grant for the same owner/provider. The advisory transaction lock serializes
   * concurrent reconnects so they cannot revoke each other's newly activated grant.
   */
  async activateReplacingProviderGrants(input: {
    userId: string; providerId: ProviderId; grantId: string; expiresAt: string | null;
    accessToken: EncryptedCredential; refreshToken?: EncryptedCredential;
    externalAccountId?: string; externalAccountLogin?: string;
  }): Promise<ProviderGrant> {
    this.validateUser(input.userId);
    if (!PROVIDERS.has(input.providerId)) throw new Error('Unknown provider.');
    if (input.expiresAt && Number.isNaN(Date.parse(input.expiresAt))) throw new Error('Invalid grant expiry.');
    return this.transaction(input.userId, async (client) => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [input.userId, input.providerId],
      );
      const selected = await client.query<Row>(
        'SELECT * FROM cloud_mesh.provider_grants WHERE id = $1 AND user_id = $2 AND provider_id = $3 FOR UPDATE',
        [input.grantId, input.userId, input.providerId],
      );
      const grant = selected.rows[0];
      if (!grant || grant.status === 'revoked') throw new Error('Provider grant is unavailable or revoked.');
      if (input.expiresAt && Date.parse(input.expiresAt) <= Date.now()) {
        throw new Error('Provider grant expiry must be in the future.');
      }
      await this.saveCredential(client, input.userId, input.grantId, 'access_token', input.accessToken);
      if (input.refreshToken) {
        await this.saveCredential(client, input.userId, input.grantId, 'refresh_token', input.refreshToken);
      }
      const activated = await client.query<Row>(
        `UPDATE cloud_mesh.provider_grants SET status = 'active', expires_at = $4::timestamptz,
         external_account_id = $5, external_account_login = $6,
         updated_at = now() WHERE id = $1 AND user_id = $2 AND provider_id = $3
         AND status <> 'revoked' RETURNING *`,
        [input.grantId, input.userId, input.providerId, input.expiresAt,
          input.externalAccountId ?? null, input.externalAccountLogin ?? null],
      );
      if (!activated.rows[0]) throw new Error('Provider grant activation failed.');
      const superseded = await client.query<{ id: string }>(
        `UPDATE cloud_mesh.provider_grants SET status = 'revoked',
         refresh_lock_token = NULL, refresh_lock_expires_at = NULL, updated_at = now()
         WHERE user_id = $1 AND provider_id = $2 AND status = 'active' AND id <> $3
         RETURNING id`,
        [input.userId, input.providerId, input.grantId],
      );
      const supersededIds = superseded.rows.map((row) => row.id);
      if (supersededIds.length > 0) {
        await client.query(
          'DELETE FROM cloud_mesh.encrypted_credentials WHERE user_id = $1 AND provider_grant_id = ANY($2::uuid[])',
          [input.userId, supersededIds],
        );
      }
      return toGrant(activated.rows[0]);
    });
  }

  async findActiveByProvider(userId: string, providerId: ProviderId): Promise<ProviderGrant | null> {
    this.validateUser(userId);
    if (!PROVIDERS.has(providerId)) throw new Error('Unknown provider.');
    return this.transaction(userId, async (client) => {
      const result = await client.query<Row>(
        `SELECT * FROM cloud_mesh.provider_grants
         WHERE user_id = $1 AND provider_id = $2 AND status = 'active'
           AND (expires_at IS NULL OR expires_at > now())
         ORDER BY updated_at DESC LIMIT 1`,
        [userId, providerId],
      );
      return result.rows[0] ? toGrant(result.rows[0]) : null;
    });
  }

  async getCredential(userId: string, grantId: string, kind: CredentialKind): Promise<EncryptedCredential | null> {
    this.validateUser(userId);
    return this.transaction(userId, async (client) => {
      const grant = await client.query<Row>(
        `SELECT * FROM cloud_mesh.provider_grants WHERE id = $1 AND user_id = $2
         AND status = 'active'
         AND ($3 = 'refresh_token' OR expires_at IS NULL OR expires_at > now()) LIMIT 1`,
        [grantId, userId, kind]);
      if (!grant.rows[0]) return null;
      const result = await client.query<CredentialRow>(
        'SELECT * FROM cloud_mesh.encrypted_credentials WHERE provider_grant_id = $1 AND user_id = $2 AND credential_kind = $3 LIMIT 1',
        [grantId, userId, kind]);
      const row = result.rows[0];
      return row ? { algorithm: row.algorithm, keyVersion: row.key_version, ciphertext: row.ciphertext,
        nonce: row.nonce, wrappedDataKey: row.wrapped_data_key, wrappingNonce: row.wrapping_nonce } : null;
    });
  }

  /** Acquire a short database-backed lease so only one request rotates a provider refresh token. */
  async acquireRefreshLease(userId: string, grantId: string): Promise<{
    lockToken: string;
    refreshToken: EncryptedCredential;
  } | null> {
    this.validateUser(userId);
    return this.transaction(userId, async (client) => {
      const claimed = await client.query<{ refresh_lock_token: string }>(
        `UPDATE cloud_mesh.provider_grants
         SET refresh_lock_token = gen_random_uuid(),
             refresh_lock_expires_at = now() + interval '90 seconds',
             updated_at = now()
         WHERE id = $1 AND user_id = $2 AND status = 'active'
           AND (refresh_lock_token IS NULL OR refresh_lock_expires_at <= now())
         RETURNING refresh_lock_token::text`,
        [grantId, userId],
      );
      const lockToken = claimed.rows[0]?.refresh_lock_token;
      if (!lockToken) return null;
      const credential = await client.query<CredentialRow>(
        `SELECT * FROM cloud_mesh.encrypted_credentials
         WHERE provider_grant_id = $1 AND user_id = $2 AND credential_kind = 'refresh_token'
         LIMIT 1`,
        [grantId, userId],
      );
      const row = credential.rows[0];
      if (!row) {
        await client.query(
          `UPDATE cloud_mesh.provider_grants SET refresh_lock_token = NULL,
           refresh_lock_expires_at = NULL WHERE id = $1 AND user_id = $2 AND refresh_lock_token = $3::uuid`,
          [grantId, userId, lockToken],
        );
        return null;
      }
      return {
        lockToken,
        refreshToken: {
          algorithm: row.algorithm, keyVersion: row.key_version, ciphertext: row.ciphertext,
          nonce: row.nonce, wrappedDataKey: row.wrapped_data_key, wrappingNonce: row.wrapping_nonce,
        },
      };
    });
  }

  /** Atomically replace both rotated credentials and clear the lease only for its current owner. */
  async completeRefresh(input: {
    userId: string; grantId: string; lockToken: string; expiresAt: string | null;
    accessToken: EncryptedCredential; refreshToken: EncryptedCredential;
    externalAccountId?: string; externalAccountLogin?: string;
  }): Promise<ProviderGrant> {
    this.validateUser(input.userId);
    if (input.expiresAt && Number.isNaN(Date.parse(input.expiresAt))) throw new Error('Invalid grant expiry.');
    return this.transaction(input.userId, async (client) => {
      const selected = await client.query<Row>(
        `SELECT * FROM cloud_mesh.provider_grants
         WHERE id = $1 AND user_id = $2 AND status = 'active'
           AND refresh_lock_token = $3::uuid AND refresh_lock_expires_at > now()
         FOR UPDATE`,
        [input.grantId, input.userId, input.lockToken],
      );
      if (!selected.rows[0]) throw new Error('Refresh lease expired or no longer belongs to this request.');
      await this.saveCredential(client, input.userId, input.grantId, 'access_token', input.accessToken);
      await this.saveCredential(client, input.userId, input.grantId, 'refresh_token', input.refreshToken);
      const updated = await client.query<Row>(
        `UPDATE cloud_mesh.provider_grants SET expires_at = $4::timestamptz,
         external_account_id = COALESCE($5, external_account_id),
         external_account_login = COALESCE($6, external_account_login),
         refresh_lock_token = NULL, refresh_lock_expires_at = NULL, updated_at = now()
         WHERE id = $1 AND user_id = $2 AND refresh_lock_token = $3::uuid RETURNING *`,
        [input.grantId, input.userId, input.lockToken, input.expiresAt,
          input.externalAccountId ?? null, input.externalAccountLogin ?? null],
      );
      if (!updated.rows[0]) throw new Error('Atomic credential rotation failed.');
      return toGrant(updated.rows[0]);
    });
  }

  async releaseRefreshLease(userId: string, grantId: string, lockToken: string): Promise<boolean> {
    this.validateUser(userId);
    return this.transaction(userId, async (client) => {
      const result = await client.query(
        `UPDATE cloud_mesh.provider_grants SET refresh_lock_token = NULL,
         refresh_lock_expires_at = NULL, updated_at = now()
         WHERE id = $1 AND user_id = $2 AND refresh_lock_token = $3::uuid RETURNING id`,
        [grantId, userId, lockToken],
      );
      return result.rows.length === 1;
    });
  }

  async revoke(userId: string, grantId: string): Promise<boolean> {
    this.validateUser(userId);
    return this.transaction(userId, async (client) => {
      const result = await client.query<Row>(
        `UPDATE cloud_mesh.provider_grants SET status = 'revoked', updated_at = now()
         WHERE id = $1 AND user_id = $2 AND status <> 'revoked' RETURNING *`, [grantId, userId]);
      if (result.rows.length !== 1) return false;
      await client.query(
        'DELETE FROM cloud_mesh.encrypted_credentials WHERE provider_grant_id = $1 AND user_id = $2',
        [grantId, userId],
      );
      return true;
    });
  }

  private async saveCredential(client: PgClientLike, userId: string, grantId: string,
    kind: CredentialKind, envelope: EncryptedCredential): Promise<void> {
    if (envelope.algorithm !== 'A256GCM-ENVELOPE' || !Number.isSafeInteger(envelope.keyVersion) || envelope.keyVersion < 1) {
      throw new Error('Invalid encrypted credential envelope.');
    }
    await client.query(
      `INSERT INTO cloud_mesh.encrypted_credentials
       (user_id, provider_grant_id, credential_kind, algorithm, key_version, ciphertext, nonce, wrapped_data_key, wrapping_nonce)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (provider_grant_id, credential_kind) DO UPDATE SET
       key_version=EXCLUDED.key_version, ciphertext=EXCLUDED.ciphertext, nonce=EXCLUDED.nonce,
       wrapped_data_key=EXCLUDED.wrapped_data_key, wrapping_nonce=EXCLUDED.wrapping_nonce, updated_at=now()
       WHERE cloud_mesh.encrypted_credentials.user_id = EXCLUDED.user_id`,
      [userId, grantId, kind, envelope.algorithm, envelope.keyVersion, envelope.ciphertext,
        envelope.nonce, envelope.wrappedDataKey, envelope.wrappingNonce]);
  }

  private async transaction<T>(userId: string, operation: (client: PgClientLike) => Promise<T>): Promise<T> {
    const client = this.createClient(this.connectionString);
    let connected = false; let begun = false;
    try {
      await client.connect(); connected = true;
      await client.query('BEGIN'); begun = true;
      await client.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [userId]);
      const result = await operation(client);
      await client.query('COMMIT'); begun = false;
      return result;
    } catch (error) {
      if (begun) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { if (connected) await client.end(); }
  }

  private validateUser(userId: string): void {
    if (!userId.trim() || userId.length > 256) throw new Error('A valid user ID is required.');
  }
}
