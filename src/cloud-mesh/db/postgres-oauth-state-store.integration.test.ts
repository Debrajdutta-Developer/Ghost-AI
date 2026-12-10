import assert from 'node:assert/strict';
import test from 'node:test';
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
