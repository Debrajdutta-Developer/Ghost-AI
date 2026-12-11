import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createLiveDataRouter } from './live-data-router.ts';

async function withServer(handler: (base: string) => Promise<void>, router: ReturnType<typeof createLiveDataRouter>) {
  const app = express();
  app.use('/api/live', router);
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind.');
  try { await handler(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('weather endpoint geocodes a city and returns current plus forecast data', async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url.hostname);
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      return new Response(JSON.stringify({ results: [{
        name: 'Kolkata', admin1: 'West Bengal', country: 'India',
        latitude: 22.57, longitude: 88.36,
      }] }), { status: 200 });
    }
    return new Response(JSON.stringify({
      timezone: 'Asia/Kolkata',
      current: { temperature_2m: 27, relative_humidity_2m: 60, wind_speed_10m: 8 },
      current_units: { temperature_2m: '°C' },
      daily: { time: ['2026-12-08'], temperature_2m_max: [29], temperature_2m_min: [19] },
      daily_units: { temperature_2m_max: '°C' },
    }), { status: 200 });
  };
  const router = createLiveDataRouter({ fetcher, now: () => Date.parse('2026-12-08T00:00:00Z') });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/live/weather?city=Kolkata`);
    assert.equal(response.status, 200);
    const body = await response.json() as { provider: string; location: { name: string }; current: { temperature_2m: number }; daily: { time: string[] } };
    assert.equal(body.provider, 'open-meteo');
    assert.equal(body.location.name, 'Kolkata');
    assert.equal(body.current.temperature_2m, 27);
    assert.equal(body.daily.time[0], '2026-12-08');
    assert.deepEqual(calls, ['geocoding-api.open-meteo.com', 'api.open-meteo.com']);
  }, router);
});

test('weather endpoint validates city and reports unknown locations', async () => {
  const router = createLiveDataRouter({ fetcher: async () => new Response(JSON.stringify({ results: [] }), { status: 200 }) });
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/live/weather?city=x`)).status, 400);
    assert.equal((await fetch(`${base}/api/live/weather?city=NoSuchPlace`)).status, 404);
  }, router);
});

test('news endpoint returns normalized recent article links and caches results', async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (input) => {
    calls += 1;
    const url = new URL(String(input));
    assert.equal(url.hostname, 'api.gdeltproject.org');
    assert.equal(url.searchParams.get('timespan'), '24h');
    return new Response(JSON.stringify({ articles: [{
      title: 'Example current affairs report',
      url: 'https://example.org/news/1',
      domain: 'example.org',
      seendate: '20261208T010000Z',
      language: 'English',
    }] }), { status: 200 });
  };
  const router = createLiveDataRouter({ fetcher, now: () => Date.parse('2026-12-08T02:00:00Z') });
  await withServer(async (base) => {
    const first = await fetch(`${base}/api/live/news?q=India`);
    assert.equal(first.status, 200);
    const body = await first.json() as { provider: string; resultCount: number; articles: Array<{ url: string }> };
    assert.equal(body.provider, 'GDELT DOC 2.0');
    assert.equal(body.resultCount, 1);
    assert.equal(body.articles[0].url, 'https://example.org/news/1');
    const second = await fetch(`${base}/api/live/news?q=India`);
    assert.equal(second.status, 200);
    assert.equal(calls, 1);
  }, router);
});

test('news endpoint validates query and rejects unsafe article URLs', async () => {
  const router = createLiveDataRouter({
    fetcher: async () => new Response(JSON.stringify({ articles: [
      { title: 'Unsafe', url: 'javascript:alert(1)' },
      { title: 'Safe', url: 'https://example.org/safe' },
    ] }), { status: 200 }),
  });
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/live/news?q=x`)).status, 400);
    const response = await fetch(`${base}/api/live/news?q=technology`);
    const body = await response.json() as { resultCount: number };
    assert.equal(body.resultCount, 1);
  }, router);
});

test('live-data endpoint hides upstream error details', async () => {
  const router = createLiveDataRouter({ fetcher: async () => { throw new Error('secret upstream detail'); } });
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/live/weather?city=Kolkata`);
    assert.equal(response.status, 502);
    const body = await response.text();
    assert.equal(body.includes('secret upstream detail'), false);
  }, router);
});
