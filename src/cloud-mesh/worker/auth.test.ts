import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from 'jose';
import {
  createManagedAuthMiddleware,
  type ManagedAuthEnvironment,
} from './auth';

async function createSignedToken(issuer: string, subject = 'user-test-1') {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA');
  const jwk = await exportJWK(publicKey);
  jwk.kid = 'cloud-mesh-test-key';
  jwk.alg = 'EdDSA';
  jwk.use = 'sig';

  const keySet = createLocalJWKSet({ keys: [jwk] });
  const token = await new SignJWT({ scope: 'openid' })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'cloud-mesh-test-key' })
    .setIssuer(issuer)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);

  return { token, keySet };
}

function createProtectedApp(keySetFactory: (url: URL) => ReturnType<typeof createLocalJWKSet>) {
  const app = new Hono<ManagedAuthEnvironment>();
  app.use('/secure/*', createManagedAuthMiddleware({ keySetFactory }));
  app.get('/secure/me', (context) =>
    context.json({ userId: context.get('authenticatedUserId') }),
  );
  return app;
}

const bindings = {
  NEON_AUTH_BASE_URL: 'https://auth.example.test/ghost_ai/auth',
  NEON_AUTH_JWKS_URL: 'https://auth.example.test/ghost_ai/auth/.well-known/jwks.json',
};

test('accepts a valid EdDSA token from the configured issuer', async () => {
  const { token, keySet } = await createSignedToken('https://auth.example.test');
  const app = createProtectedApp(() => keySet);
  const response = await app.request('/secure/me', {
    headers: { Authorization: `Bearer ${token}` },
  }, bindings);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { userId: 'user-test-1' });
});

test('rejects a token signed by a different issuer', async () => {
  const { token, keySet } = await createSignedToken('https://attacker.example');
  const app = createProtectedApp(() => keySet);
  const response = await app.request('/secure/me', {
    headers: { Authorization: `Bearer ${token}` },
  }, bindings);

  assert.equal(response.status, 401);
});

test('rejects a missing or malformed bearer token', async () => {
  const { keySet } = await createSignedToken('https://auth.example.test');
  const app = createProtectedApp(() => keySet);

  const missing = await app.request('/secure/me', {}, bindings);
  const malformed = await app.request('/secure/me', {
    headers: { Authorization: 'Basic not-a-bearer-token' },
  }, bindings);

  assert.equal(missing.status, 401);
  assert.equal(malformed.status, 401);
});

test('fails closed when Managed Auth configuration is missing', async () => {
  const { token, keySet } = await createSignedToken('https://auth.example.test');
  const app = createProtectedApp(() => keySet);
  const response = await app.request('/secure/me', {
    headers: { Authorization: `Bearer ${token}` },
  }, {});

  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'authentication_unavailable');
});

test('rejects non-HTTPS issuer and JWKS configuration', async () => {
  const { token, keySet } = await createSignedToken('http://auth.example.test');
  const app = createProtectedApp(() => keySet);
  const response = await app.request('/secure/me', {
    headers: { Authorization: `Bearer ${token}` },
  }, {
    NEON_AUTH_BASE_URL: 'http://auth.example.test/auth',
    NEON_AUTH_JWKS_URL: 'https://auth.example.test/jwks',
  });

  assert.equal(response.status, 503);
});
