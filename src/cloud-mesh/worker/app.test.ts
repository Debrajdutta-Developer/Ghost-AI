import test from 'node:test';
import assert from 'node:assert/strict';
import { createControlPlaneApp } from './app';

test('health endpoint is public, minimal, and protected by security headers', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/healthz');

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'ghost-ai-cloud-mesh-control-plane',
  });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
  assert.ok(response.headers.get('X-Request-Id'));
});

test('readiness fails closed when identity and database bindings are absent', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/readyz');

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    status: 'blocked',
    missing: ['hyperdrive_binding', 'neon_auth_base_url', 'neon_auth_jwks_url', 'origin_allowlist', 'provider_vault_key'],
    checks: {
      hyperdrive_binding: 'missing',
      hyperdrive_database: 'not_checked',
      neon_auth: 'missing',
      origin_allowlist: 'missing',
      provider_execution: 'vault_key_missing',
    },
  });
});

test('task writes reject unauthenticated callers before reaching the disabled handler', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/tasks', { method: 'POST' });

  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('CORS rejects origins not explicitly allowlisted', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/healthz', {
    headers: { Origin: 'https://untrusted.example' },
  }, { APP_ORIGIN: 'https://app.example' });

  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});

test('CORS reflects only an exact configured origin', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/healthz', {
    headers: { Origin: 'https://app.example' },
  }, { APP_ORIGIN: 'https://app.example' });

  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
  assert.equal(response.headers.get('Access-Control-Allow-Credentials'), 'true');
});

test('GitHub connect route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/github/connect', { method: 'POST' });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('GitHub OAuth callback rejects malformed state without touching providers', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/oauth/github/callback?state=bad&code=sample');
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'invalid_oauth_state');
});

test('GitHub disconnect route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/github/grant-123/disconnect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('GitHub refresh route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/github/grant-123/refresh', { method: 'POST' });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});



test('Cloudflare credential connection route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/cloudflare/connect', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId: 'a'.repeat(32), apiToken: 'never-send-a-real-token' }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('Neon credential connection route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/neon/connect', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: 'never-send-a-real-key' }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('provider connection listing requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers');
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('Cloudflare local disconnect requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/cloudflare/grant-123/disconnect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('Neon local disconnect requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/neon/grant-123/disconnect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('provider execution route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'provider-exec-key-0001' },
    body: JSON.stringify({ capabilityId: 'neon.projects.list', version: 1, payload: { action: 'projects.list' } }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('security gate dispatch requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/security-gates/dispatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true, commitSha: 'a'.repeat(40), idempotencyKey: 'gate-idempotency-1234' }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('GitHub Actions webhook fails closed when no webhook secret is configured', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/webhooks/github/actions', {
    method: 'POST',
    headers: { 'X-GitHub-Event': 'workflow_run', 'X-Hub-Signature-256': 'sha256=' + '0'.repeat(64) },
    body: JSON.stringify({ action: 'completed' }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'webhook_unavailable');
});


test('Google Drive connect route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/google-drive/connect', { method: 'POST' });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('Google Drive callback rejects malformed state before provider access', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/oauth/google-drive/callback?state=bad&code=sample');
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'invalid_oauth_state');
});

test('Google Drive backup route requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/backups/google-drive', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true, grantId: 'grant-123', snapshot: { data: [] } }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});


test('Google Drive restore validation requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/backups/google-drive/validate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true, grantId: 'grant-123', fileId: 'backup-file-123' }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});


test('readiness becomes ready only when Hyperdrive, identity, origin, and vault are configured', async () => {
  const app = createControlPlaneApp({ probeDatabase: async () => true });
  const response = await app.request('/readyz', {}, {
    HYPERDRIVE: { connectionString: 'postgres://staging.invalid/db' },
    NEON_AUTH_BASE_URL: 'https://auth.example',
    NEON_AUTH_JWKS_URL: 'https://auth.example/.well-known/jwks.json',
    APP_ORIGIN: 'https://app.example',
    VAULT_ACTIVE_KEY_VERSION: '1',
    VAULT_KEY_V1: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 'ready',
    missing: [],
    checks: {
      hyperdrive_binding: 'configured',
      hyperdrive_database: 'available',
      neon_auth: 'configured',
      origin_allowlist: 'configured',
      provider_execution: 'implemented',
    },
  });
});

test('readiness reports only a generic Hyperdrive availability failure', async () => {
  const app = createControlPlaneApp({ probeDatabase: async () => false });
  const response = await app.request('/readyz', {}, {
    HYPERDRIVE: { connectionString: 'postgres://staging.invalid/db' },
    NEON_AUTH_BASE_URL: 'https://auth.example',
    NEON_AUTH_JWKS_URL: 'https://auth.example/.well-known/jwks.json',
    APP_ORIGIN: 'https://app.example',
    VAULT_ACTIVE_KEY_VERSION: '1',
    VAULT_KEY_V1: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  });

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    status: 'blocked',
    missing: ['hyperdrive_database_unavailable'],
    checks: {
      hyperdrive_binding: 'configured',
      hyperdrive_database: 'unavailable',
      neon_auth: 'configured',
      origin_allowlist: 'configured',
      provider_execution: 'implemented',
    },
  });
});


test('Render provider connection requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/render/connect', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: 'never-send-a-real-key' }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('Vercel provider connection requires an authenticated session', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/providers/vercel/connect', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken: 'never-send-a-real-token', teamId: 'team_123456' }),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'unauthorized');
});

test('Render and Vercel provider disconnect routes require an authenticated session', async () => {
  const app = createControlPlaneApp();
  for (const provider of ['render', 'vercel']) {
    const response = await app.request('/api/v1/providers/' + provider + '/grant-123/disconnect', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true }),
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error, 'unauthorized');
  }
});
