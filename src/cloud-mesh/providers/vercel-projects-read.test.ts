import test from 'node:test';
import assert from 'node:assert/strict';
import { VercelProjectsReadAdapter } from './vercel-projects-read';

const credentials = { getAccessToken: async () => 'server-only-vercel-token' };

test('lists sanitized Vercel projects and applies an optional team filter', async () => {
  let requested = '';
  let authorization = '';
  const adapter = new VercelProjectsReadAdapter(credentials, async (input, init) => {
    requested = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    return Response.json({
      projects: [{
        id: 'prj_123456',
        name: 'ghost-ui',
        framework: 'vite',
        createdAt: 1764547200000,
        updatedAt: 1764633600000,
        targets: { production: { url: 'ghost-ui.vercel.app' } },
        env: { SECRET: 'must-not-leak' },
      }],
    });
  });
  const result = await adapter.execute({
    action: 'projects.list', limit: 5, teamId: 'team_123456',
  }, { userId: 'owner-1' });
  assert.match(requested, /limit=5/);
  assert.match(requested, /teamId=team_123456/);
  assert.equal(authorization, 'Bearer server-only-vercel-token');
  assert.equal(JSON.stringify(result).includes('must-not-leak'), false);
  assert.equal(await adapter.verify(result), true);
});

test('rejects malformed Vercel team IDs before credential access', async () => {
  let tokenReads = 0;
  const adapter = new VercelProjectsReadAdapter({ getAccessToken: async () => { tokenReads++; return 'x'; } },
    async () => Response.json({ projects: [] }));
  await assert.rejects(() => adapter.execute({
    action: 'projects.list', teamId: '../other',
  }, { userId: 'owner-1' }));
  assert.equal(tokenReads, 0);
});

test('rejects malformed Vercel project responses', async () => {
  const adapter = new VercelProjectsReadAdapter(credentials, async () => Response.json({ projects: {} }));
  await assert.rejects(() => adapter.execute({ action: 'projects.list' }, { userId: 'owner-1' }));
});
