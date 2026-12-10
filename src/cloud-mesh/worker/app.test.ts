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
    missing: ['database_binding', 'authentication_secret', 'origin_allowlist'],
  });
});

test('task writes remain disabled until secure adapters exist', async () => {
  const app = createControlPlaneApp();
  const response = await app.request('/api/v1/tasks', { method: 'POST' });

  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'control_plane_not_configured');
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
