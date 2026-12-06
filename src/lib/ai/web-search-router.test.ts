import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebSearchRouter } from './web-search-router.ts';
import express from 'express';
import { createServer } from 'node:http';

async function withServer(handler: (base: string) => Promise<void>, router: ReturnType<typeof createWebSearchRouter>) {
  const app = express();
  app.use('/api/search', router);
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind.');
  try { await handler(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('web search validates query and count before calling provider', async () => {
  let calls = 0;
  const router = createWebSearchRouter({ apiKey: 'test-key', fetcher: async () => { calls++; throw new Error('unexpected'); } });
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/search?q=x`)).status, 400);
    assert.equal((await fetch(`${base}/api/search?q=valid&count=11`)).status, 400);
    assert.equal(calls, 0);
  }, router);
});

test('web search returns normalized HTTPS results and never leaks provider credentials', async () => {
  let requested = '';
  const router = createWebSearchRouter({
    apiKey: 'secret-test-key',
    fetcher: async (input, init) => {
      requested = String(input);
      assert.equal(new Headers(init?.headers).get('X-Subscription-Token'), 'secret-test-key');
      return new Response(JSON.stringify({ web: { results: [
        { title: 'NIST', url: 'https://www.nist.gov/example', description: 'Standards' },
        { title: 'Unsafe', url: 'http://bad.example', description: 'Drop this' },
        { title: 'Invalid', url: 'javascript:alert(1)' },
      ] } }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/search?q=zero%20trust`);
    assert.equal(response.status, 200);
    const body = await response.json() as { results: Array<{ url: string }>; resultCount: number };
    assert.equal(body.resultCount, 1);
    assert.equal(body.results[0].url, 'https://www.nist.gov/example');
    assert.match(requested, /q=zero\+trust/);
    assert.equal(JSON.stringify(body).includes('secret-test-key'), false);
  }, router);
});

test('web search fails closed when provider is not configured', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/search?q=research`);
    assert.equal(response.status, 503);
  }, createWebSearchRouter());
});

test('web search maps upstream rate limiting and timeout to safe responses', async () => {
  await withServer(async (base) => {
    const limited = await fetch(`${base}/api/search?q=research`);
    assert.equal(limited.status, 429);
  }, createWebSearchRouter({ apiKey: 'key', fetcher: async () => new Response('{}', { status: 429 }) }));

  await withServer(async (base) => {
    const response = await fetch(`${base}/api/search?q=research`);
    assert.equal(response.status, 504);
  }, createWebSearchRouter({ apiKey: 'key', timeoutMs: 10, fetcher: (_input, init) =>
    new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })),
  }));
});
