import test from 'node:test';
import assert from 'node:assert/strict';
import { ProviderCredentialConnectionService } from './provider-credential-connection';

function harness(fetcher: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const calls: Array<Record<string, unknown>> = [];
  const grants = {
    createPending: async (userId: string, providerId: string, scopes: string[]) => {
      calls.push({ op: 'createPending', userId, providerId, scopes });
      return { id: 'grant-123' };
    },
    activateReplacingProviderGrants: async (input: Record<string, unknown>) => {
      calls.push({ op: 'activateReplacingProviderGrants', ...input });
      return { id: 'grant-123' };
    },
    revoke: async (userId: string, grantId: string) => {
      calls.push({ op: 'revoke', userId, grantId });
      return true;
    },
  };
  const vault = {
    encrypt: async (context: Record<string, unknown>, secret: string) => {
      calls.push({ op: 'encrypt', context, secret });
      return { algorithm: 'A256GCM-ENVELOPE', keyVersion: 1, ciphertext: 'encrypted', nonce: 'nonce',
        wrappedDataKey: 'wrapped', wrappingNonce: 'wrapnonce' };
    },
  };
  return { service: new ProviderCredentialConnectionService(grants as never, vault as never, fetcher), calls };
}

test('Cloudflare connection verifies Pages read access before encrypting the token', async () => {
  let requested = '';
  const { service, calls } = harness(async (input, init) => {
    requested = String(input);
    assert.equal(init?.method, 'GET');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer cf-test-token');
    return Response.json({ success: true, result: [] });
  });
  const result = await service.connectCloudflare({
    userId: 'owner-1', accountId: 'a'.repeat(32), apiToken: 'cf-test-token',
  });
  assert.match(requested, /\/accounts\/[a-f0-9]{32}\/pages\/projects/);
  assert.deepEqual(result, { providerId: 'cloudflare', grantId: 'grant-123', resourceAccess: 'read-only' });
  assert.deepEqual(calls.map((item) => item.op), ['createPending', 'encrypt', 'activateReplacingProviderGrants']);
  assert.equal(calls.some((item) => item.secret === 'cf-test-token'), true);
  assert.equal(JSON.stringify(result).includes('cf-test-token'), false);
  assert.equal(calls.find((item) => item.op === 'activateReplacingProviderGrants')?.providerId, 'cloudflare');
});

test('Neon connection supports org-scoped API keys and stores only encrypted credentials', async () => {
  let requested = '';
  const { service, calls } = harness(async (input, init) => {
    requested = String(input);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer napi-test-token');
    return Response.json({ projects: [] });
  });
  const result = await service.connectNeon({
    userId: 'owner-1', apiKey: 'napi-test-token', orgId: 'org-example-1234',
  });
  assert.match(requested, /org_id=org-example-1234/);
  assert.deepEqual(result, { providerId: 'neon', grantId: 'grant-123', resourceAccess: 'read-only' });
  assert.deepEqual(calls.map((item) => item.op), ['createPending', 'encrypt', 'activateReplacingProviderGrants']);
  assert.equal(calls.find((item) => item.op === 'activateReplacingProviderGrants')?.providerId, 'neon');
});

test('provider credentials are not stored when provider verification fails', async () => {
  const { service, calls } = harness(async () => Response.json({ success: false, errors: [] }, { status: 403 }));
  await assert.rejects(
    service.connectCloudflare({ userId: 'owner-1', accountId: 'a'.repeat(32), apiToken: 'bad-token' }),
    /provider_credential_verification_failed/,
  );
  assert.deepEqual(calls, []);
});

test('pending grants are revoked if vault persistence fails', async () => {
  const fetcher = async () => Response.json({ projects: [] });
  const calls: string[] = [];
  const grants = {
    createPending: async () => { calls.push('pending'); return { id: 'grant-123' }; },
    activateReplacingProviderGrants: async () => { throw new Error('database failure'); },
    revoke: async () => { calls.push('revoke'); return true; },
  };
  const vault = { encrypt: async () => ({ algorithm: 'A256GCM-ENVELOPE', keyVersion: 1,
    ciphertext: 'x', nonce: 'x', wrappedDataKey: 'x', wrappingNonce: 'x' }) };
  const service = new ProviderCredentialConnectionService(grants as never, vault as never, fetcher);
  await assert.rejects(service.connectNeon({ userId: 'owner-1', apiKey: 'napi-test-token' }),
    /neon_credential_storage_failed/);
  assert.deepEqual(calls, ['pending', 'revoke']);
});

test('rejects malformed identifiers and empty credentials before network access', async () => {
  let calls = 0;
  const { service } = harness(async () => { calls += 1; return Response.json({}); });
  await assert.rejects(service.connectCloudflare({ userId: 'owner-1', accountId: 'bad', apiToken: 'token' }));
  await assert.rejects(service.connectNeon({ userId: 'owner-1', apiKey: '' }));
  assert.equal(calls, 0);
});


test('provider verification requests disable redirects and use a bounded timeout', async () => {
  let init: RequestInit | undefined;
  const { service } = harness(async (_input, requestInit) => {
    init = requestInit;
    return Response.json({ projects: [] });
  });
  await service.connectNeon({ userId: 'owner-1', apiKey: 'napi-test-token' });
  assert.equal(init?.method, 'GET');
  assert.equal(init?.redirect, 'error');
  assert.ok(init?.signal instanceof AbortSignal);
});

test('oversized provider verification responses are rejected before grant creation', async () => {
  const { service, calls } = harness(async () =>
    new Response('x'.repeat(512_001), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  await assert.rejects(
    service.connectNeon({ userId: 'owner-1', apiKey: 'napi-test-token' }),
    /provider_credential_verification_failed/,
  );
  assert.deepEqual(calls, []);
});
