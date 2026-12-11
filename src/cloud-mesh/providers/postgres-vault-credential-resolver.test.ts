import test from 'node:test';
import assert from 'node:assert/strict';
import { PostgresVaultCredentialResolver } from './postgres-vault-credential-resolver';

const activeGrant = {
  id: 'grant-1', userId: 'owner-1', providerId: 'cloudflare' as const,
  scopes: [], status: 'active' as const, expiresAt: null,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  externalAccountId: null, externalAccountLogin: null,
};

test('resolves only the active credential bound to the authenticated owner and provider', async () => {
  const calls: unknown[][] = [];
  const resolver = new PostgresVaultCredentialResolver({
    findActiveByProvider: async (...args: unknown[]) => { calls.push(args); return activeGrant; },
    getCredential: async (...args: unknown[]) => {
      calls.push(args);
      return { algorithm: 'A256GCM-ENVELOPE', keyVersion: 1, ciphertext: 'cipher',
        nonce: 'nonce', wrappedDataKey: 'wrapped', wrappingNonce: 'wrapnonce' };
    },
  } as never, {
    decrypt: async (context: unknown) => {
      calls.push([context]);
      return 'server-only-token';
    },
  } as never);

  assert.equal(await resolver.getAccessToken('owner-1', 'cloudflare'), 'server-only-token');
  assert.deepEqual(calls[0], ['owner-1', 'cloudflare']);
  assert.deepEqual(calls[1], ['owner-1', 'grant-1', 'access_token']);
  assert.deepEqual(calls[2], [{ userId: 'owner-1', providerId: 'cloudflare', grantId: 'grant-1' }]);
});

test('rejects a grant owned by another user before decrypting credentials', async () => {
  let decrypted = false;
  const resolver = new PostgresVaultCredentialResolver({
    findActiveByProvider: async () => ({ ...activeGrant, userId: 'other-owner' }),
    getCredential: async () => { throw new Error('must not be called'); },
  } as never, { decrypt: async () => { decrypted = true; return 'token'; } } as never);

  await assert.rejects(() => resolver.getAccessToken('owner-1', 'cloudflare'));
  assert.equal(decrypted, false);
});

test('rejects missing credentials and invalid decrypted token material', async () => {
  const missing = new PostgresVaultCredentialResolver({
    findActiveByProvider: async () => activeGrant,
    getCredential: async () => null,
  } as never, { decrypt: async () => 'token' } as never);
  await assert.rejects(() => missing.getAccessToken('owner-1', 'cloudflare'));

  const invalid = new PostgresVaultCredentialResolver({
    findActiveByProvider: async () => activeGrant,
    getCredential: async () => ({ algorithm: 'A256GCM-ENVELOPE', keyVersion: 1, ciphertext: 'x',
      nonce: 'x', wrappedDataKey: 'x', wrappingNonce: 'x' }),
  } as never, { decrypt: async () => 'token\\nleak' } as never);
  await assert.rejects(() => invalid.getAccessToken('owner-1', 'cloudflare'));
});
