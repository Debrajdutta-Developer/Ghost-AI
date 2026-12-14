import { Router } from 'express';
import { retrieveLiveNews, retrieveLiveWeather } from './live-intelligence.ts';

export interface LiveDataDependencies {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}

interface CacheEntry {
  expiresAt: number;
  value: Record<string, unknown>;
}

export function createLiveDataRouter(dependencies: LiveDataDependencies = {}) {
  const router = Router();
  const fetcher = dependencies.fetcher ?? fetch;
  const now = dependencies.now ?? Date.now;
  const timeoutMs = dependencies.timeoutMs ?? 8_000;
  const cache = new Map<string, CacheEntry>();
  const requestWindows = new Map<string, { startedAt: number; count: number }>();
  let lastNewsRequestAt = 0;

  function cached(key: string): Record<string, unknown> | undefined {
    const entry = cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now()) {
      cache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  function store(key: string, value: Record<string, unknown>, ttlMs: number) {
    if (cache.size > 250) {
      for (const [cacheKey, entry] of cache) {
        if (entry.expiresAt <= now()) cache.delete(cacheKey);
      }
      while (cache.size > 250) cache.delete(cache.keys().next().value as string);
    }
    cache.set(key, { value, expiresAt: now() + ttlMs });
  }

  router.use((req, res, next) => {
    const client = req.ip || req.socket.remoteAddress || 'unknown';
    const timestamp = now();
    const window = requestWindows.get(client);
    if (window && timestamp - window.startedAt < 60_000 && window.count >= 30) {
      res.status(429).json({ error: 'Live-data request limit reached. Try again shortly.' });
      return;
    }
    if (!window || timestamp - window.startedAt >= 60_000) {
      requestWindows.set(client, { startedAt: timestamp, count: 1 });
    } else {
      window.count += 1;
    }
    next();
  });

  router.get('/weather', async (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    if (city.length < 2 || city.length > 100) {
      res.status(400).json({ error: 'city must contain 2 to 100 characters.' });
      return;
    }
    const key = `weather:${city.toLowerCase()}`;
    const existing = cached(key);
    if (existing) {
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ ...existing, cache: 'hit' });
      return;
    }
    try {
      const result = await retrieveLiveWeather(city, fetcher, now, timeoutMs);
      store(key, { ...result }, 10 * 60_000);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ ...result, cache: 'miss' });
    } catch (error) {
      const notFound = error instanceof Error && error.message === 'No matching location was found.';
      res.status(notFound ? 404 : 502).json({
        error: notFound ? 'No matching location was found.' : 'Live weather data is temporarily unavailable.',
      });
    }
  });

  router.get('/news', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (query.length < 2 || query.length > 120) {
      res.status(400).json({ error: 'q must contain 2 to 120 characters.' });
      return;
    }
    const key = `news:${query.toLowerCase()}`;
    const existing = cached(key);
    if (existing) {
      res.setHeader('Cache-Control', 'private, max-age=120');
      res.json({ ...existing, cache: 'hit' });
      return;
    }
    if (now() - lastNewsRequestAt < 5_000) {
      res.status(429).json({ error: 'News provider limit reached. Retry in a few seconds.' });
      return;
    }
    lastNewsRequestAt = now();
    try {
      const result = await retrieveLiveNews(query, fetcher, now, timeoutMs);
      store(key, { ...result }, 5 * 60_000);
      res.setHeader('Cache-Control', 'private, max-age=120');
      res.json({ ...result, cache: 'miss' });
    } catch {
      res.status(502).json({ error: 'Live news data is temporarily unavailable.' });
    }
  });

  return router;
}
