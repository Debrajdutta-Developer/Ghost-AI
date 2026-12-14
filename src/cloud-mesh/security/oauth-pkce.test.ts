import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryOAuthStateStore, OAuthPkceService } from './oauth-pkce';

const config = {
  authorizationEndpoint: 'https://github.com/login/oauth/authorize',
  clientId: 'test-client',
  redirectUri: 'https://ghost.example.com/oauth/github/callback',
  allowedRedirectUris: ['https://ghost.example.com/oauth/github/callback'],
  scopes: ['read:user', 'repo:status'],
};

test('creates authorization URL with state and S256 PKCE', async () => {
  const service = new OAuthPkceService(new InMemoryOAuthStateStore());
  const { authorizationUrl } = await service.begin({ userId: 'user-1', providerId: 'github', grantId: 'grant-1', config, now: 1000 });
  const url = new URL(authorizationUrl);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(url.searchParams.get('code_challenge'));
  assert.ok(url.searchParams.get('state'));
  assert.ok(url.searchParams.get('nonce'));
});

test('consumes state once and rejects replay or malformed values', async () => {
  const service = new OAuthPkceService(new InMemoryOAuthStateStore());
  const { authorizationUrl } = await service.begin({ userId: 'user-1', providerId: 'github', grantId: 'grant-1', config, now: 1000 });
  const state = new URL(authorizationUrl).searchParams.get('state')!;
  const first = await service.consume(state, 2000);
  assert.equal(first?.userId, 'user-1');
  assert.equal(first?.grantId, 'grant-1');
  assert.equal(await service.consume(state, 2000), null);
  assert.equal(await service.consume('bad', 2000), null);
});

test('rejects unapproved and insecure redirect URIs', async () => {
  const service = new OAuthPkceService(new InMemoryOAuthStateStore());
  await assert.rejects(service.begin({ userId: 'user-1', providerId: 'github', grantId: 'grant-1',
    config: { ...config, redirectUri: 'https://evil.example/callback' } }), /not allowlisted/);
  await assert.rejects(service.begin({ userId: 'user-1', providerId: 'github', grantId: 'grant-1',
    config: { ...config, redirectUri: 'http://ghost.example.com/callback' } }), /HTTPS/);
});


test('adds validated Google offline-consent parameters without overriding protocol fields', async () => {
  const service = new OAuthPkceService(new InMemoryOAuthStateStore());
  const { authorizationUrl } = await service.begin({
    userId: 'user-1', providerId: 'google-drive', grantId: 'grant-google-1',
    config: {
      authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
      clientId: 'google-client-id',
      redirectUri: 'https://ghost.example.com/oauth/google-drive/callback',
      allowedRedirectUris: ['https://ghost.example.com/oauth/google-drive/callback'],
      scopes: ['https://www.googleapis.com/auth/drive.file'],
      authorizationParams: { access_type: 'offline', prompt: 'consent' },
    },
    now: 1000,
  });
  const url = new URL(authorizationUrl);
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('prompt'), 'consent');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  await assert.rejects(service.begin({
    userId: 'user-1', providerId: 'google-drive', grantId: 'grant-google-2',
    config: {
      authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
      clientId: 'google-client-id',
      redirectUri: 'https://ghost.example.com/oauth/google-drive/callback',
      allowedRedirectUris: ['https://ghost.example.com/oauth/google-drive/callback'],
      scopes: ['drive.file'],
      authorizationParams: { state: 'attacker-controlled' },
    },
  }), /provider-specific OAuth authorization parameter/);
});
