import assert from 'node:assert/strict';
import test from 'node:test';
import { EncryptedCredentialVault, type CredentialVaultKeyring } from './credential-vault';

function keyringFor(keys: Map<number, CryptoKey>, active: number): CredentialVaultKeyring {
  return {
    getActiveVersion: async () => active,
    getWrappingKey: async (version) => keys.get(version) ?? null,
  };
}

async function makeKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

const context = { userId: 'user-1', providerId: 'github', grantId: 'grant-1' };

test('encrypts and decrypts without storing plaintext in the envelope', async () => {
  const keys = new Map([[1, await makeKey()]]);
  const vault = new EncryptedCredentialVault(keyringFor(keys, 1));
  const token = 'test-token-never-store-in-plaintext';
  const envelope = await vault.encrypt(context, token);
  assert.equal(envelope.algorithm, 'A256GCM-ENVELOPE');
  assert.equal(envelope.keyVersion, 1);
  assert.equal(JSON.stringify(envelope).includes(token), false);
  assert.equal(await vault.decrypt(context, envelope), token);
});

test('binds ciphertext to user, provider and grant identity', async () => {
  const keys = new Map([[1, await makeKey()]]);
  const vault = new EncryptedCredentialVault(keyringFor(keys, 1));
  const envelope = await vault.encrypt(context, 'secret');
  await assert.rejects(
    vault.decrypt({ ...context, userId: 'other-user' }, envelope),
  );
  await assert.rejects(
    vault.decrypt({ ...context, providerId: 'google-drive' }, envelope),
  );
});

test('rotates data-key wrapping to the new active key version', async () => {
  const oldKey = await makeKey();
  const newKey = await makeKey();
  const oldVault = new EncryptedCredentialVault(keyringFor(new Map([[1, oldKey]]), 1));
  const envelope = await oldVault.encrypt(context, 'rotation-test');
  const rotatedVault = new EncryptedCredentialVault(keyringFor(new Map([[1, oldKey], [2, newKey]]), 2));
  const rotated = await rotatedVault.rotate(context, envelope);
  assert.equal(rotated.keyVersion, 2);
  assert.notEqual(rotated.wrappedDataKey, envelope.wrappedDataKey);
  assert.equal(await rotatedVault.decrypt(context, rotated), 'rotation-test');
});

test('rejects unavailable key versions and oversized credentials', async () => {
  const vault = new EncryptedCredentialVault(keyringFor(new Map(), 1));
  await assert.rejects(vault.encrypt(context, 'secret'), /unavailable/);
  const available = new EncryptedCredentialVault(keyringFor(new Map([[1, await makeKey()]]), 1));
  await assert.rejects(available.encrypt(context, 'x'.repeat(32_769)), /32 KiB/);
});
