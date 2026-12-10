import test from 'node:test';
import assert from 'node:assert/strict';
import { NeonManagementReadAdapter } from './neon-management-read';

const credentials = { getAccessToken: async () => 'server-only-token' };

test('lists Neon projects with optional organization scope and sanitized fields', async () => {
  let requested = '';
  const adapter = new NeonManagementReadAdapter(credentials, async (input, init) => {
    requested = String(input);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer server-only-token');
    return Response.json({ projects: [{
      id: 'quiet-river-123',
      name: 'Ghost AI',
      region_id: 'aws-ap-south-1',
      created_at: '2026-12-10T00:00:00Z',
      branch_count: 2,
      connection_uri: 'postgres://must-not-leak',
    }] });
  });
  const result = await adapter.execute({ action: 'projects.list', orgId: 'org-example-1234' }, { userId: 'owner-1' });
  assert.match(requested, /org_id=org-example-1234/);
  assert.equal(JSON.stringify(result).includes('must-not-leak'), false);
  assert.equal(await adapter.verify(result), true);
});

test('lists branches only under a validated project identifier', async () => {
  let requested = '';
  const adapter = new NeonManagementReadAdapter(credentials, async (input) => {
    requested = String(input);
    return Response.json({ branches: [{ id: 'br-cool-river-123', name: 'dev', parent_id: null, primary: false }] });
  });
  const result = await adapter.execute({ action: 'branches.list', projectId: 'quiet-river-123', limit: 5 }, { userId: 'owner-1' });
  assert.match(requested, /\/projects\/quiet-river-123\/branches\?limit=5/);
  assert.equal(await adapter.verify(result), true);
});

test('rejects malformed project IDs and unknown operations', async () => {
  let calls = 0;
  const adapter = new NeonManagementReadAdapter(credentials, async () => { calls++; return Response.json({}); });
  await assert.rejects(() => adapter.execute({ action: 'branches.list', projectId: '../../other' }, { userId: 'owner-1' }));
  await assert.rejects(() => adapter.execute({ action: 'projects.delete' }, { userId: 'owner-1' }));
  assert.equal(calls, 0);
});

test('rejects provider responses outside the bounded JSON contract', async () => {
  const adapter = new NeonManagementReadAdapter(credentials, async () => new Response('not-json'));
  await assert.rejects(() => adapter.execute({ action: 'projects.list' }, { userId: 'owner-1' }));
});
