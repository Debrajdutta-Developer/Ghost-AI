import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeInstitutionalBearer, type InstitutionalAuditEvent } from './institutional-auth';
import { loadServerConfig } from '../config/server-config';

const config = loadServerConfig({
  GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://id.example.test/introspect',
  GHOST_INSTITUTIONAL_CLIENT_ID: 'test-client',
  GHOST_INSTITUTIONAL_CLIENT_SECRET: 'test-secret',
  GHOST_INSTITUTIONAL_ISSUER: 'https://id.example.test/',
  GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai-api',
  GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'tenant-a',
  GHOST_INSTITUTIONAL_AUDIT_URL: 'https://audit.example.test/events',
  GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'audit-test-token',
});

function mockResponse(payload: Record<string, unknown>, ok = true): Response {
  return new Response(JSON.stringify(payload), {
    status: ok ? 200 : 503,
    headers: { 'Content-Type': 'application/json' },
  });
}

const validClaims = {
  active: true,
  sub: 'subject-123',
  iss: 'https://id.example.test/',
  aud: ['ghost-ai-api'],
  exp: 10_600,
  iat: 10_000,
  tenant_id: 'tenant-a',
  scope: 'openid ghost:cybersecurity:read',
  jti: 'token-123',
};

test('denies when institutional auth is not configured', async () => {
  const events: InstitutionalAuditEvent[] = [];
  const result = await authorizeInstitutionalBearer('Bearer token', loadServerConfig({}), {
    audit: (event) => { events.push(event); },
  });
  assert.equal(result.principal, undefined);
  assert.equal(result.reasonCode, 'auth_not_configured');
  assert.equal(events[0].outcome, 'denied');
});

test('denies missing and malformed bearer credentials without contacting the IdP', async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    return mockResponse(validClaims);
  };
  const result = await authorizeInstitutionalBearer('Basic abc', config, { fetcher });
  assert.equal(result.reasonCode, 'missing_bearer_token');
  assert.equal(calls, 0);
});

test('validates issuer, audience, tenant, scope, expiry, and active status', async () => {
  const events: InstitutionalAuditEvent[] = [];
  let requestUrl = '';
  let requestBody = '';
  let requestAuthorization = '';
  const fetcher: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    requestBody = String(init?.body ?? '');
    requestAuthorization = new Headers(init?.headers).get('Authorization') ?? '';
    return mockResponse(validClaims);
  };
  const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher,
    audit: (event) => { events.push(event); },
    nowSeconds: 10_100,
  });
  assert.equal(result.reasonCode, 'allowed');
  assert.equal(result.principal?.subject, 'subject-123');
  assert.equal(result.principal?.tenantId, 'tenant-a');
  assert.equal(result.principal?.capabilities.includes('defensive_cybersecurity'), true);
  assert.equal(requestUrl, 'https://id.example.test/introspect');
  assert.match(requestBody, /token=opaque-token/);
  assert.match(requestAuthorization, /^Basic /);
  assert.equal(events[0].outcome, 'allowed');
});

test('denies inactive, expired, wrong-issuer, wrong-audience, wrong-tenant, and missing-scope tokens', async () => {
  const mutations = [
    { active: false },
    { exp: 10_000 },
    { iss: 'https://attacker.example/' },
    { aud: 'other-api' },
    { tenant_id: 'tenant-outside-allowlist' },
    { scope: 'openid profile' },
  ];
  for (const mutation of mutations) {
    const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
      fetcher: async () => mockResponse({ ...validClaims, ...mutation }),
      nowSeconds: 10_100,
      audit: () => undefined,
    });
    assert.equal(result.principal, undefined);
    assert.notEqual(result.reasonCode, 'allowed');
  }
});

test('fails closed when introspection service is unavailable', async () => {
  const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher: async () => mockResponse({}, false),
    audit: () => undefined,
  });
  assert.equal(result.principal, undefined);
  assert.equal(result.reasonCode, 'introspection_unavailable');
});

test('rejects tokens with excessive lifetime or future issue time', async () => {
  const longLived = await authorizeInstitutionalBearer('Bearer token', config, {
    fetcher: async () => mockResponse({ ...validClaims, exp: 20_000 }),
    nowSeconds: 10_100,
    audit: () => undefined,
  });
  const futureIssued = await authorizeInstitutionalBearer('Bearer token', config, {
    fetcher: async () => mockResponse({ ...validClaims, iat: 10_500 }),
    nowSeconds: 10_100,
    audit: () => undefined,
  });
  assert.equal(longLived.reasonCode, 'invalid_claims');
  assert.equal(futureIssued.reasonCode, 'invalid_claims');
});


test('audit records use pseudonymous subject and tenant identifiers', async () => {
  const events: InstitutionalAuditEvent[] = [];
  await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher: async () => mockResponse(validClaims),
    audit: (event) => { events.push(event); },
    nowSeconds: 10_100,
  });
  assert.notEqual(events[0].subjectId, 'subject-123');
  assert.notEqual(events[0].tenantId, 'tenant-a');
  assert.match(events[0].subjectId ?? '', /^[a-f0-9]{64}$/);
  assert.match(events[0].tenantId ?? '', /^[a-f0-9]{64}$/);
});

test('fails closed if the audit sink cannot record an allowed access event', async () => {
  const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher: async () => mockResponse(validClaims),
    audit: () => { throw new Error('audit store unavailable'); },
    nowSeconds: 10_100,
  });
  assert.equal(result.principal, undefined);
  assert.equal(result.reasonCode, 'introspection_unavailable');
});

test('rejects an oversized introspection response', async () => {
  const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher: async () => new Response('x'.repeat(20_000), { status: 200 }),
    audit: () => undefined,
    nowSeconds: 10_100,
  });
  assert.equal(result.principal, undefined);
  assert.equal(result.reasonCode, 'introspection_unavailable');
});


test('delivers the access event to the configured external audit service before allowing access', async () => {
  let auditUrl = '';
  let auditAuthorization = '';
  let auditPayload: Record<string, unknown> | undefined;
  const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher: async () => mockResponse(validClaims),
    auditFetcher: async (input, init) => {
      auditUrl = String(input);
      auditAuthorization = new Headers(init?.headers).get('Authorization') ?? '';
      auditPayload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(null, { status: 204 });
    },
    nowSeconds: 10_100,
  });
  assert.equal(result.reasonCode, 'allowed');
  assert.equal(auditUrl, 'https://audit.example.test/events');
  assert.equal(auditAuthorization, 'Bearer audit-test-token');
  assert.equal(auditPayload?.outcome, 'allowed');
  assert.equal(auditPayload?.subjectId === 'subject-123', false);
});

test('denies access when the external audit service does not acknowledge the event', async () => {
  const result = await authorizeInstitutionalBearer('Bearer opaque-token', config, {
    fetcher: async () => mockResponse(validClaims),
    auditFetcher: async () => new Response(null, { status: 503 }),
    nowSeconds: 10_100,
  });
  assert.equal(result.principal, undefined);
  assert.equal(result.reasonCode, 'introspection_unavailable');
});
