import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createNeonAuthMiddleware } from './neon-auth';

async function signedToken(issuer: string, subject = 'user-1') {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA');
  const jwk = await exportJWK(publicKey);
  jwk.kid = 'test-key';
  jwk.alg = 'EdDSA';
  jwk.use = 'sig';
  const keySet = createLocalJWKSet({ keys: [jwk] });
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setIssuer(issuer)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
  return { token, keySet };
}

async function requestWith(options: Parameters<typeof createNeonAuthMiddleware>[0], token?: string) {
  const app = express();
  app.get('/api/ai/status', createNeonAuthMiddleware(options), (_req, res) => {
    res.json({ userId: res.locals.ghostUserId ?? null });
  });
  const server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('test server did not bind');
    return await fetch(`http://127.0.0.1:${address.port}/api/ai/status`, {
      headers: token ? { 'X-Ghost-Session': token } : {},
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

test('allows requests when auth rollout is explicitly disabled', async () => {
  const response = await requestWith({ required: false });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { userId: null });
});

test('accepts a valid Neon Auth issuer token and exposes only its verified subject', async () => {
  const { token, keySet } = await signedToken('https://auth.example.test');
  const response = await requestWith({
    required: true,
    issuer: 'https://auth.example.test/path',
    jwksUrl: 'https://auth.example.test/jwks',
    keySetFactory: () => keySet,
  }, token);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { userId: 'user-1' });
});

test('rejects a token from a different issuer', async () => {
  const { token, keySet } = await signedToken('https://attacker.example');
  const response = await requestWith({
    required: true,
    issuer: 'https://auth.example.test',
    jwksUrl: 'https://auth.example.test/jwks',
    keySetFactory: () => keySet,
  }, token);
  assert.equal(response.status, 401);
});

test('rejects missing session tokens and fails closed on incomplete configuration', async () => {
  const missing = await requestWith({
    required: true,
    issuer: 'https://auth.example.test',
    jwksUrl: 'https://auth.example.test/jwks',
  });
  const unavailable = await requestWith({ required: true });
  assert.equal(missing.status, 401);
  assert.equal(unavailable.status, 503);
});

test('rejects non-HTTPS auth configuration', async () => {
  const { token, keySet } = await signedToken('http://auth.example.test');
  const response = await requestWith({
    required: true,
    issuer: 'http://auth.example.test',
    jwksUrl: 'https://auth.example.test/jwks',
    keySetFactory: () => keySet,
  }, token);
  assert.equal(response.status, 503);
});
