import test from 'node:test';
import assert from 'node:assert/strict';
import { searchOpenProviders } from './open-search-providers.ts';

test('open search aggregates OpenAlex, Crossref and Wikipedia without API credentials', async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url.hostname);
    if (url.hostname === 'api.openalex.org') {
      return new Response(JSON.stringify({ results: [{
        title: 'Zero Trust Architecture',
        id: 'https://openalex.org/W123',
        publication_date: '2025-01-01',
        authorships: [{ author: { display_name: 'A. Researcher' } }],
      }] }), { status: 200 });
    }
    if (url.hostname === 'api.crossref.org') {
      return new Response(JSON.stringify({ message: { items: [{
        title: ['Identity Security Research'],
        DOI: '10.1234/example',
        publisher: 'Example Press',
        published: { 'date-parts': [[2024]] },
      }] } }), { status: 200 });
    }
    return new Response(JSON.stringify({ pages: [{
      key: 'Zero_trust_security_model',
      title: 'Zero trust',
      description: 'A security concept.',
    }] }), { status: 200 });
  };
  const results = await searchOpenProviders('zero trust', fetcher);
  assert.deepEqual(new Set(calls), new Set(['api.openalex.org', 'api.crossref.org', 'en.wikipedia.org']));
  assert.equal(results.length, 3);
  assert.deepEqual(new Set(results.map((item) => item.provider)), new Set(['openalex', 'crossref', 'wikipedia']));
  assert.ok(results.every((item) => item.url.startsWith('https://')));
});

test('open search tolerates individual provider failure and validates query bounds', async () => {
  const results = await searchOpenProviders('quantum', async (input) => {
    if (String(input).includes('openalex')) throw new Error('offline');
    return new Response('{}', { status: 200 });
  });
  assert.deepEqual(results, []);
  await assert.rejects(() => searchOpenProviders('x'), /2 to 200/);
});
