import assert from 'node:assert/strict';
import test from 'node:test';
import { exportPKCS8, generateKeyPair, jwtVerify } from 'jose';
import { GitHubAppInstallationTokenProvider } from './github-app-token';

test('mints and caches a short-lived GitHub App token with least-privilege permissions', async () => {
  const pair = await generateKeyPair('RS256', { extractable: true });
  const privateKey = await exportPKCS8(pair.privateKey);
  let calls = 0;
  const provider = new GitHubAppInstallationTokenProvider({
    GITHUB_APP_ID: '12345',
    GITHUB_APP_INSTALLATION_ID: '67890',
    GITHUB_APP_PRIVATE_KEY_PKCS8: privateKey,
  }, async (url, init) => {
    calls += 1;
    assert.equal(String(url), 'https://api.github.com/app/installations/67890/access_tokens');
    assert.equal(init?.method, 'POST');
    const authorization = new Headers(init?.headers).get('Authorization')!;
    const verified = await jwtVerify(authorization.slice('Bearer '.length), pair.publicKey, {
      issuer: '12345', algorithms: ['RS256'],
    });
    assert.equal(verified.protectedHeader.typ, 'JWT');
    assert.deepEqual(JSON.parse(String(init?.body)), {
      permissions: { actions: 'write', contents: 'write' },
    });
    return Response.json({
      token: 'ghs_test_installation_token_value',
      expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
      permissions: { actions: 'write', contents: 'write' },
    });
  });

  assert.equal(await provider.getToken(), 'ghs_test_installation_token_value');
  assert.equal(await provider.getToken(), 'ghs_test_installation_token_value');
  assert.equal(calls, 1);
});

test('fails closed for missing key material or overbroad token permissions', async () => {
  const missing = new GitHubAppInstallationTokenProvider({});
  await assert.rejects(missing.getToken(), /unavailable/);

  const pair = await generateKeyPair('RS256', { extractable: true });
  const privateKey = await exportPKCS8(pair.privateKey);
  const overbroad = new GitHubAppInstallationTokenProvider({
    GITHUB_APP_ID: '12345',
    GITHUB_APP_INSTALLATION_ID: '67890',
    GITHUB_APP_PRIVATE_KEY_PKCS8: privateKey,
  }, async () => Response.json({
    token: 'ghs_test_installation_token_value',
    expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
    permissions: { actions: 'write', contents: 'read' },
  }));
  await assert.rejects(overbroad.getToken(), /permissions or expiry/);
});
