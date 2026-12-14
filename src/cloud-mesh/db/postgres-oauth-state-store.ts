import { Client } from 'pg';
import type { OAuthPendingAuthorization, OAuthStateStore } from '../security/oauth-pkce';
import { EncryptedCredentialVault } from '../security/credential-vault';

type ProviderId = OAuthPendingAuthorization['providerId'];
type Row = {
  state_hash: string;
  user_id: string;
  provider_id: ProviderId;
  grant_id: string | null;
  redirect_uri: string;
  algorithm: 'A256GCM-ENVELOPE';
  key_version: number;
  verifier_ciphertext: string;
  verifier_nonce: string;
  wrapped_data_key: string;
  wrapping_nonce: string;
  nonce: string;
  expires_at: Date | string;
};
type QueryResult<RowType> = { rows: RowType[] };
interface PgClientLike {
  connect(): Promise<void>;
  query<RowType = Row>(sql: string, values?: unknown[]): Promise<QueryResult<RowType>>;
  end(): Promise<void>;
}
type ClientFactory = (connectionString: string) => PgClientLike;

const PROVIDERS = new Set<ProviderId>(['github', 'cloudflare', 'google-drive', 'neon']);
const iso = (value: Date | string): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Database returned an invalid OAuth expiry.');
  return date.toISOString();
};

/** Durable Neon/PostgreSQL OAuth state store with encrypted PKCE verifier and atomic one-time consumption. */
export class PostgresOAuthStateStore implements OAuthStateStore {
  constructor(
    private readonly connectionString: string,
    private readonly vault: EncryptedCredentialVault,
    private readonly createClient: ClientFactory = (connection) =>
      new Client({ connectionString: connection, connectionTimeoutMillis: 5_000 }) as unknown as PgClientLike,
  ) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async put(record: OAuthPendingAuthorization): Promise<void> {
    this.validate(record);
    const context = { userId: record.userId, providerId: record.providerId, grantId: record.stateHash };
    const encrypted = await this.vault.encrypt(context, record.codeVerifier);
    await this.withUserTransaction(record.userId, async (client) => {
      await client.query(
        `INSERT INTO cloud_mesh.oauth_pending_states
         (state_hash, user_id, provider_id, grant_id, redirect_uri, algorithm, key_version,
          verifier_ciphertext, verifier_nonce, wrapped_data_key, wrapping_nonce, nonce, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::timestamptz)`,
        [record.stateHash, record.userId, record.providerId, record.grantId, record.redirectUri,
          encrypted.algorithm, encrypted.keyVersion, encrypted.ciphertext, encrypted.nonce,
          encrypted.wrappedDataKey, encrypted.wrappingNonce, record.nonce,
          new Date(record.expiresAt).toISOString()],
      );
    });
  }

  async consume(stateHash: string, now: number): Promise<OAuthPendingAuthorization | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(stateHash) || !Number.isFinite(now)) return null;
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect();
      connected = true;
      const result = await client.query<Row>(
        'SELECT * FROM cloud_mesh.consume_oauth_state($1, $2::timestamptz)',
        [stateHash, new Date(now).toISOString()],
      );
      const row = result.rows[0];
      if (!row || !row.grant_id) return null;
      const expiresAt = Date.parse(iso(row.expires_at));
      if (expiresAt <= now || !PROVIDERS.has(row.provider_id)) return null;
      const codeVerifier = await this.vault.decrypt(
        { userId: row.user_id, providerId: row.provider_id, grantId: row.state_hash },
        { algorithm: row.algorithm, keyVersion: row.key_version,
          ciphertext: row.verifier_ciphertext, nonce: row.verifier_nonce,
          wrappedDataKey: row.wrapped_data_key, wrappingNonce: row.wrapping_nonce },
      );
      return {
        stateHash: row.state_hash, userId: row.user_id, providerId: row.provider_id,
        grantId: row.grant_id, redirectUri: row.redirect_uri, codeVerifier, nonce: row.nonce,
        expiresAt,
      };
    } finally {
      if (connected) await client.end();
    }
  }

  private async withUserTransaction<T>(userId: string, operation: (client: PgClientLike) => Promise<T>): Promise<T> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    let begun = false;
    try {
      await client.connect();
      connected = true;
      await client.query('BEGIN');
      begun = true;
      await client.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [userId]);
      const result = await operation(client);
      await client.query('COMMIT');
      begun = false;
      return result;
    } catch (error) {
      if (begun) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      if (connected) await client.end();
    }
  }

  private validate(record: OAuthPendingAuthorization): void {
    if (!record.userId.trim() || record.userId.length > 256 ||
        !PROVIDERS.has(record.providerId) || !record.grantId.trim() || record.grantId.length > 128 ||
        !/^[A-Za-z0-9_-]{43}$/.test(record.stateHash) ||
        !/^[A-Za-z0-9_-]{40,64}$/.test(record.codeVerifier) ||
        !/^[A-Za-z0-9_-]{40,64}$/.test(record.nonce) ||
        !Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now()) {
      throw new Error('Invalid OAuth pending state record.');
    }
    const redirect = new URL(record.redirectUri);
    if (redirect.protocol !== 'https:' || redirect.username || redirect.password || redirect.hash) {
      throw new Error('OAuth pending redirect URI must be safe HTTPS.');
    }
  }
}
