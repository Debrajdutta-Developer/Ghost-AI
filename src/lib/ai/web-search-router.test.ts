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

function openProviderFetcher(): typeof fetch {
  return async (input) => {
    const host = new URL(String(input)).hostname;
    if (host === 'api.openalex.org') {
      return new Response(JSON.stringify({ results: [{
        title: 'NIST Zero Trust',
        id: 'https://openalex.org/W1',
        publication_date: '2025-01-01',
      }] }), { status: 200 });
    }
    if (host === 'api.crossref.org') {
      return new Response(JSON.stringify({ message: { items: [] } }), { status: 200 });
    }
    return new Response(JSON.stringify({ pages: [{
      key: 'Zero_trust',
      title: 'Zero trust',
      description: 'Security architecture reference.',
    }] }), { status: 200 });
  };
}

test('open search validates query and result count before calling providers', async () => {
  let calls = 0;
  const router = createWebSearchRouter({ fetcher: async () => { calls++; throw new Error('unexpected'); } });
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/search?q=x`)).status, 400);
    assert.equal((await fetch(`${base}/api/search?q=valid&count=16`)).status, 400);
    assert.equal(calls, 0);
  }, router);
});

test('open search works without a paid key and returns normalized public provider results', async () => {
  const router = createWebSearchRouter({ fetcher: openProviderFetcher() });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/search?q=zero%20trust`);
    assert.equal(response.status, 200);
    const body = await response.json() as { results: Array<{ url: string; provider?: string }>; resultCount: number; provider: string };
    assert.equal(body.provider, 'open-public-apis');
    assert.equal(body.resultCount, 2);
    assert.ok(body.results.every((item) => item.url.startsWith('https://')));
    assert.deepEqual(new Set(body.results.map((item) => item.provider)), new Set(['openalex', 'wikipedia']));
  }, router);
});

test('open search endpoint tolerates provider outages without exposing upstream details', async () => {
  const router = createWebSearchRouter({ fetcher: async () => { throw new Error('private upstream detail'); } });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/search?q=research`);
    assert.equal(response.status, 200);
    const body = await response.json() as { results: unknown[] };
    assert.deepEqual(body.results, []);
    assert.equal(JSON.stringify(body).includes('private upstream detail'), false);
  }, router);
});

test('optional Brave results can be appended but are not required', async () => {
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    if (url.hostname === 'api.search.brave.com') {
      return new Response(JSON.stringify({ web: { results: [
        { title: 'Brave result', url: 'https://example.org/page', description: 'Optional result' },
      ] } }), { status: 200 });
    }
    return openProviderFetcher()(input);
  };
  const router = createWebSearchRouter({ apiKey: 'secret-test-key', fetcher });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/search?q=zero%20trust`);
    const body = await response.json() as { results: Array<{ provider?: string }> };
    assert.ok(body.results.some((item) => item.provider === 'brave-search'));
    assert.equal(JSON.stringify(body).includes('secret-test-key'), false);
  }, router);
});
