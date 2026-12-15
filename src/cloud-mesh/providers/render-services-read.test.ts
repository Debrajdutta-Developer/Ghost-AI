import test from 'node:test';
import assert from 'node:assert/strict';
import { RenderServicesReadAdapter } from './render-services-read';

const credentials = { getAccessToken: async () => 'server-only-render-token' };

test('lists sanitized Render services and never exposes environment values', async () => {
  let requested = '';
  let authorization = '';
  const adapter = new RenderServicesReadAdapter(credentials, async (input, init) => {
    requested = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    return Response.json([{
      service: {
        id: 'srv-123456',
        name: 'ghost-api',
        type: 'web_service',
        region: 'oregon',
        serviceDetails: { url: 'https://ghost-api.onrender.com' },
        envVars: [{ key: 'API_KEY', value: 'must-not-leak' }],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    }]);
  });
  const result = await adapter.execute({ action: 'services.list', limit: 5 }, { userId: 'owner-1' });
  assert.match(requested, /limit=5/);
  assert.equal(authorization, 'Bearer server-only-render-token');
  assert.equal(JSON.stringify(result).includes('must-not-leak'), false);
  assert.equal(await adapter.verify(result), true);
});

test('rejects unsupported Render actions before credential access', async () => {
  let tokenReads = 0;
  const adapter = new RenderServicesReadAdapter({ getAccessToken: async () => { tokenReads++; return 'x'; } },
    async () => Response.json([]));
  await assert.rejects(() => adapter.execute({ action: 'services.delete' }, { userId: 'owner-1' }));
  assert.equal(tokenReads, 0);
});

test('rejects malformed Render API responses', async () => {
  const adapter = new RenderServicesReadAdapter(credentials, async () => Response.json({ services: [] }));
  await assert.rejects(() => adapter.execute({ action: 'services.list' }, { userId: 'owner-1' }));
});
