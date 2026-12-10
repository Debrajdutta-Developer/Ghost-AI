import assert from 'node:assert/strict';
import test from 'node:test';
import { GitHubOAuthClient } from './github-oauth';

const baseInput = {
  clientId: 'github-client-id',
  clientSecret: 'github-client-secret',
  code: 'authorization-code',
  codeVerifier: 'A'.repeat(43),
  redirectUri: 'https://ghost.example.com/oauth/github/callback',
  now: 1_000,
};

test('exchanges authorization code with PKCE and parses expiring token response', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  const client = new GitHubOAuthClient(async (url, init) => {
    requestUrl = String(url);
    requestInit = init;
    return Response.json({
      access_token: 'gho-test-access-token',
      refresh_token: 'ghr-test-refresh-token',
      expires_in: 28_800,
      refresh_token_expires_in: 15_897_600,
      scope: 'read:user,repo:status',
      token_type: 'bearer',
    });
  });

  const result = await client.exchangeCode(baseInput);
  assert.equal(requestUrl, 'https://github.com/login/oauth/access_token');
  assert.equal(requestInit?.method, 'POST');
  assert.equal(requestInit?.redirect, 'error');
  const body = new URLSearchParams(String(requestInit?.body));
  assert.equal(requestInit?.headers && (requestInit.headers as Record<string, string>)['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(body.get('code_verifier'), baseInput.codeVerifier);
  assert.equal(body.get('redirect_uri'), baseInput.redirectUri);
  assert.deepEqual(result.scopes, ['read:user', 'repo:status']);
  assert.equal(result.accessTokenExpiresAt, new Date(1_000 + 28_800_000).toISOString());
  assert.equal(result.refreshTokenExpiresAt, new Date(1_000 + 15_897_600_000).toISOString());
});

test('rejects malformed verifier and unsafe redirect before network request', async () => {
  let called = false;
  const client = new GitHubOAuthClient(async () => {
    called = true;
    return Response.json({});
  });
  await assert.rejects(client.exchangeCode({ ...baseInput, codeVerifier: 'short' }), /PKCE verifier/);
  await assert.rejects(client.exchangeCode({ ...baseInput, redirectUri: 'http://ghost.example.com/callback' }), /HTTPS/);
  assert.equal(called, false);
});

test('rejects provider error and malformed token payloads', async () => {
  const rejected = new GitHubOAuthClient(async () => Response.json({ error: 'bad_verification_code' }));
  await assert.rejects(rejected.exchangeCode(baseInput), /rejected/);

  const malformed = new GitHubOAuthClient(async () => Response.json({
    access_token: 'token', token_type: 'mac', scope: '',
  }));
  await assert.rejects(malformed.exchangeCode(baseInput), /token type/);
});


test('refreshes an expiring GitHub token and requires a rotated refresh token', async () => {
  let requestInit: RequestInit | undefined;
  const client = new GitHubOAuthClient(async (_url, init) => {
    requestInit = init;
    return Response.json({
      access_token: 'gho-rotated-access',
      refresh_token: 'ghr-rotated-refresh',
      expires_in: 28_800,
      refresh_token_expires_in: 15_897_600,
      scope: 'repo',
      token_type: 'bearer',
    });
  });
  const result = await client.refreshAccessToken({
    clientId: 'client-id', clientSecret: 'client-secret',
    refreshToken: 'ghr-old-refresh', now: 10_000,
  });
  const body = new URLSearchParams(String(requestInit?.body));
  assert.equal(body.get('grant_type'), 'refresh_token');
  assert.equal(body.get('refresh_token'), 'ghr-old-refresh');
  assert.equal(result.accessToken, 'gho-rotated-access');
  assert.equal(result.refreshToken, 'ghr-rotated-refresh');
});

test('fails closed when refresh response omits the rotated refresh token', async () => {
  const client = new GitHubOAuthClient(async () => Response.json({
    access_token: 'gho-new-access', token_type: 'bearer', scope: 'repo',
  }));
  await assert.rejects(client.refreshAccessToken({
    clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'ghr-old-refresh',
  }), /rotated refresh token/);
});

test('verifies GitHub account identity through the fixed API origin', async () => {
  let requestUrl = '';
  const client = new GitHubOAuthClient(async (url) => {
    requestUrl = String(url);
    return Response.json({ id: 123456, login: 'ghost-user' });
  });
  assert.deepEqual(await client.getAccountIdentity('gho-test-token'), { id: 123456, login: 'ghost-user' });
  assert.equal(requestUrl, 'https://api.github.com/user');
});

test('rejects malformed GitHub account identity', async () => {
  const client = new GitHubOAuthClient(async () => Response.json({ id: '123', login: 'bad login' }));
  await assert.rejects(client.getAccountIdentity('gho-test-token'), /invalid account identity/);
});

test('revokes a GitHub OAuth grant through the fixed API endpoint', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  const client = new GitHubOAuthClient(async (url, init) => {
    requestUrl = String(url);
    requestInit = init;
    return new Response(null, { status: 204 });
  });
  await client.revokeGrant({ clientId: 'client-id', clientSecret: 'client-secret', accessToken: 'gho-revoke-token' });
  assert.equal(requestUrl, 'https://api.github.com/applications/client-id/grant');
  assert.equal(requestInit?.method, 'DELETE');
  assert.equal(requestInit?.redirect, 'error');
  assert.equal((requestInit?.headers as Record<string, string>).Authorization, 'Basic ' + btoa('client-id:client-secret'));
  assert.deepEqual(JSON.parse(String(requestInit?.body)), { access_token: 'gho-revoke-token' });
});

test('treats an already absent GitHub OAuth grant as revoked', async () => {
  const client = new GitHubOAuthClient(async () => new Response(null, { status: 404 }));
  await client.revokeGrant({ clientId: 'client-id', clientSecret: 'client-secret', accessToken: 'gho-token' });
});

test('fails closed when GitHub OAuth grant revocation fails', async () => {
  const client = new GitHubOAuthClient(async () => new Response(null, { status: 503 }));
  await assert.rejects(client.revokeGrant({ clientId: 'client-id', clientSecret: 'client-secret', accessToken: 'gho-token' }), /revocation failed/);
});