import assert from 'node:assert/strict';
import test from 'node:test';
import { CloudflareSecretKeyring } from './cloudflare-secret-keyring';

const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));

test('imports a configured 256-bit secret as a non-extractable key', async () => {
  const keyring = new CloudflareSecretKeyring({ VAULT_ACTIVE_KEY_VERSION: '1', VAULT_KEY_V1: key });
  const imported = await keyring.getWrappingKey(1);
  assert.ok(imported);
  assert.equal(imported.extractable, false);
  assert.deepEqual(imported.usages, ['encrypt', 'decrypt']);
});

test('fails closed for missing, malformed and unsupported key versions', async () => {
  const missing = new CloudflareSecretKeyring({ VAULT_ACTIVE_KEY_VERSION: '1' });
  await assert.rejects(missing.getWrappingKey(1), /could not be loaded/);
  const malformed = new CloudflareSecretKeyring({ VAULT_ACTIVE_KEY_VERSION: '1', VAULT_KEY_V1: 'not-base64' });
  await assert.rejects(malformed.getWrappingKey(1), /could not be loaded/);
  assert.equal(await malformed.getWrappingKey(4), null);
  const missingActiveVersion = new CloudflareSecretKeyring({ VAULT_KEY_V1: key });
  await assert.rejects(missingActiveVersion.getActiveVersion(), /not configured/);
  const unsupportedActiveVersion = new CloudflareSecretKeyring({ VAULT_ACTIVE_KEY_VERSION: '4', VAULT_KEY_V1: key });
  await assert.rejects(unsupportedActiveVersion.getActiveVersion(), /not configured/);
});
