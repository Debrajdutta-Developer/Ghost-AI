import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decryptCredential, encryptCredential, rotateCredentialKey, validateProviderGrant, type VaultKey } from './credential-vault';

const keyA: VaultKey = { keyId: 'vault-2026-01', rawBase64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' };
const keyB: VaultKey = { keyId: 'vault-2026-02', rawBase64: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=' };
const context = { userId: 'user-123', providerId: 'github' as const, credentialId: 'cred_12345678' };

test('encrypts and decrypts with context binding', async () => {
  const encrypted = await encryptCredential('opaque-access-token', context, keyA);
  assert.notEqual(encrypted.ciphertext, 'opaque-access-token');
  assert.equal(await decryptCredential(encrypted, context, keyA), 'opaque-access-token');
  await assert.rejects(() => decryptCredential(encrypted, { ...context, userId: 'other-user' }, keyA));
  await assert.rejects(() => decryptCredential(encrypted, { ...context, providerId: 'cloudflare' }, keyA));
});
test('uses a fresh nonce for each encryption', async () => {
  const first = await encryptCredential('same-token', context, keyA);
  const second = await encryptCredential('same-token', context, keyA);
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, second.ciphertext);
});
test('rejects tampering and wrong key versions', async () => {
  const encrypted = await encryptCredential('token', context, keyA);
  await assert.rejects(() => decryptCredential({ ...encrypted, ciphertext: encrypted.ciphertext.slice(0, -4) + 'AAAA' }, context, keyA));
  await assert.rejects(() => decryptCredential(encrypted, context, keyB), /unsupported_or_wrong_key/);
});
test('rotates ciphertext to a new key', async () => {
  const encrypted = await encryptCredential('rotate-me', context, keyA);
  const rotated = await rotateCredentialKey(encrypted, context, keyA, keyB);
  assert.equal(rotated.keyId, keyB.keyId);
  assert.equal(await decryptCredential(rotated, context, keyB), 'rotate-me');
});
test('rejects malformed keys and oversized credentials', async () => {
  await assert.rejects(() => encryptCredential('token', context, { keyId: 'bad', rawBase64: 'AQ==' }), /invalid_key_length/);
  await assert.rejects(() => encryptCredential('x'.repeat(70_000), context, keyA), /credential_too_large/);
});
test('validates scopes and expiry', () => {
  assert.deepEqual(validateProviderGrant({ userId: 'user-123', providerId: 'github', scopes: ['repo:read'], expiresAt: '2027-01-01T00:00:00.000Z', now: '2026-12-10T00:00:00.000Z' }), { ok: true });
  assert.deepEqual(validateProviderGrant({ userId: 'user-123', providerId: 'github', scopes: ['repo:write *'], expiresAt: '2027-01-01T00:00:00.000Z', now: '2026-12-10T00:00:00.000Z' }), { ok: false, reason: 'invalid_scopes' });
  assert.deepEqual(validateProviderGrant({ userId: 'user-123', providerId: 'github', scopes: ['repo:read'], expiresAt: '2026-01-01T00:00:00.000Z', now: '2026-12-10T00:00:00.000Z' }), { ok: false, reason: 'grant_expired_or_invalid' });
});
