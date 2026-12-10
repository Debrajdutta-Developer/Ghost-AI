import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudflarePagesReadAdapter } from './cloudflare-pages-read';

const credentials = { getAccessToken: async () => 'server-only-token' };

test('lists Cloudflare Pages projects and strips environment secrets', async () => {
  let requested = '';
  let auth = '';
  const adapter = new CloudflarePagesReadAdapter(credentials, async (input, init) => {
    requested = String(input);
    auth = new Headers(init?.headers).get('Authorization') ?? '';
    return Response.json({
      success: true,
      result: [{
        id: 'project-id',
        name: 'ghost-ai',
        production_branch: 'main',
        subdomain: 'ghost-ai.pages.dev',
        domains: ['ghost.example'],
        framework: 'vite',
        env_vars: { API_KEY: { type: 'secret_text', value: 'must-not-leak' } },
        latest_deployment: { id: 'deploy-1', url: 'https://ghost-ai.pages.dev', latest_stage: { status: 'success' } },
      }],
      result_info: { total_count: 1 },
    });
  });
  const result = await adapter.execute({ action: 'pages.projects.list', accountId: 'a'.repeat(32) }, { userId: 'owner-1' });
  assert.match(requested, /per_page=10/);
  assert.equal(auth, 'Bearer server-only-token');
  assert.equal(JSON.stringify(result).includes('must-not-leak'), false);
  assert.equal(await adapter.verify(result), true);
});

test('rejects invalid account IDs before credential access or network calls', async () => {
  let tokenReads = 0;
  let fetchCalls = 0;
  const adapter = new CloudflarePagesReadAdapter({ getAccessToken: async () => { tokenReads++; return 'x'; } },
    async () => { fetchCalls++; return Response.json({}); });
  await assert.rejects(() => adapter.execute({ action: 'pages.projects.list', accountId: '../invalid' }, { userId: 'owner-1' }));
  assert.equal(tokenReads, 0);
  assert.equal(fetchCalls, 0);
});

test('rejects failed and malformed Cloudflare API responses', async () => {
  const adapter = new CloudflarePagesReadAdapter(credentials, async () => Response.json({ success: false, result: [] }));
  await assert.rejects(() => adapter.execute({ action: 'pages.projects.list', accountId: 'b'.repeat(32) }, { userId: 'owner-1' }));
});
