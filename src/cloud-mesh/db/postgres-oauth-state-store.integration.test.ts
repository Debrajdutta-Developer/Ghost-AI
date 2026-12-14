import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from 'pg';
import { EncryptedCredentialVault } from '../security/credential-vault';
import { PostgresOAuthStateStore } from './postgres-oauth-state-store';
import { PostgresProviderGrantRepository } from './postgres-provider-grant-repository';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;
const keyBytes = new Uint8Array(32).fill(19);

const makeVault = async () => {
  const key = await crypto.subtle.importKey(
    'raw', keyBytes, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
  return new EncryptedCredentialVault({
    async getActiveVersion() { return 1; },
    async getWrappingKey(version: number) { return version === 1 ? key : null; },
  });
};

const randomDigest = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replaceAll('+', '-').replaceAll('/', '_');
};

test('PostgreSQL OAuth state is encrypted and atomically consumed once', {
  skip: !connectionString,
}, async () => {
  const grants = new PostgresProviderGrantRepository(connectionString!);
  const grant = await grants.createPending('oauth-integration-user', 'github', ['read:user']);
  const store = new PostgresOAuthStateStore(connectionString!, await makeVault());
  const stateHash = randomDigest();
  const now = Date.now();
  const record = {
    stateHash, userId: 'oauth-integration-user', providerId: 'github' as const, grantId: grant.id,
    redirectUri: 'https://ghost.example.com/oauth/github/callback',
    codeVerifier: 'A'.repeat(43), nonce: 'B'.repeat(43), expiresAt: now + 60_000,
  };

  await store.put(record);
  const consumed = await Promise.all([
    store.consume(stateHash, now + 1),
    store.consume(stateHash, now + 1),
  ]);
  assert.equal(consumed.filter(Boolean).length, 1);
  assert.equal(consumed.find(Boolean)?.codeVerifier, record.codeVerifier);
  assert.equal(consumed.find(Boolean)?.grantId, grant.id);
  assert.equal(await store.consume(stateHash, now + 2), null);
});

test('PostgreSQL OAuth state rejects expired consume attempts', {
  skip: !connectionString,
}, async () => {
  const grants = new PostgresProviderGrantRepository(connectionString!);
  const grant = await grants.createPending('oauth-expiry-user', 'google-drive', ['drive.file']);
  const store = new PostgresOAuthStateStore(connectionString!, await makeVault());
  const stateHash = randomDigest();
  const now = Date.now();
  await store.put({
    stateHash, userId: 'oauth-expiry-user', providerId: 'google-drive', grantId: grant.id,
    redirectUri: 'https://ghost.example.com/oauth/google-drive/callback',
    codeVerifier: 'C'.repeat(43), nonce: 'D'.repeat(43), expiresAt: now + 60_000,
  });
  assert.equal(await store.consume(stateHash, now + 61_000), null);
  assert.equal(await store.consume(stateHash, now + 61_001), null);
});


test('PostgreSQL provider refresh lease allows one rotator and atomically replaces both credentials', {
  skip: !connectionString,
}, async () => {
  const userId = 'oauth-refresh-integration-user';
  const grants = new PostgresProviderGrantRepository(connectionString!);
  const vault = await makeVault();
  const grant = await grants.createPending(userId, 'github', ['read:user']);
  const context = { userId, providerId: 'github' as const, grantId: grant.id };
  const initialAccess = await vault.encrypt(context, 'gho-initial-access');
  const initialRefresh = await vault.encrypt(context, 'ghr-initial-refresh');
  const active = await grants.activateWithCredentials({
    userId, grantId: grant.id,
    expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    accessToken: initialAccess, refreshToken: initialRefresh,
    externalAccountId: '123456', externalAccountLogin: 'ghost-user',
  });
  assert.equal(active.externalAccountId, '123456');
  assert.equal(active.externalAccountLogin, 'ghost-user');

  const leases = await Promise.all([
    grants.acquireRefreshLease(userId, grant.id),
    grants.acquireRefreshLease(userId, grant.id),
  ]);
  assert.equal(leases.filter(Boolean).length, 1);
  const lease = leases.find(Boolean)!;

  const nextAccess = await vault.encrypt(context, 'gho-rotated-access');
  const nextRefresh = await vault.encrypt(context, 'ghr-rotated-refresh');
  const updated = await grants.completeRefresh({
    userId, grantId: grant.id, lockToken: lease.lockToken,
    expiresAt: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
    accessToken: nextAccess, refreshToken: nextRefresh,
  });
  assert.equal(updated.status, 'active');
  assert.equal(updated.externalAccountLogin, 'ghost-user');

  const storedAccess = await grants.getCredential(userId, grant.id, 'access_token');
  const storedRefresh = await grants.getCredential(userId, grant.id, 'refresh_token');
  assert.ok(storedAccess);
  assert.ok(storedRefresh);
  assert.equal(await vault.decrypt(context, storedAccess!), 'gho-rotated-access');
  assert.equal(await vault.decrypt(context, storedRefresh!), 'ghr-rotated-refresh');
});


test('expired access token remains refreshable through its active refresh credential', {
  skip: !connectionString,
}, async () => {
  const userId = 'oauth-expired-access-user';
  const grants = new PostgresProviderGrantRepository(connectionString!);
  const vault = await makeVault();
  const grant = await grants.createPending(userId, 'github', ['read:user']);
  const context = { userId, providerId: 'github' as const, grantId: grant.id };
  const access = await vault.encrypt(context, 'gho-expiring-access');
  const refresh = await vault.encrypt(context, 'ghr-still-valid-refresh');
  await grants.activateWithCredentials({
    userId, grantId: grant.id,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    accessToken: access, refreshToken: refresh,
  });

  const client = new Client({ connectionString: connectionString! });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [userId]);
    await client.query(
      "UPDATE cloud_mesh.provider_grants SET expires_at = now() - interval '1 second' WHERE id = $1 AND user_id = $2",
      [grant.id, userId],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }

  assert.equal(await grants.getCredential(userId, grant.id, 'access_token'), null);
  assert.ok(await grants.getCredential(userId, grant.id, 'refresh_token'));
  const lease = await grants.acquireRefreshLease(userId, grant.id);
  assert.ok(lease);
  assert.equal(await grants.releaseRefreshLease(userId, grant.id, lease!.lockToken), true);
});
