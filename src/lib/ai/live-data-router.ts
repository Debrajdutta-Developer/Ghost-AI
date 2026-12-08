import { Router } from 'express';

type JsonRecord = Record<string, unknown>;

export interface LiveDataDependencies {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}

interface CacheEntry {
  expiresAt: number;
  value: Record<string, unknown>;
}

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.replace(/\\s+/g, ' ').trim().slice(0, maxLength) : '';
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function createJsonFetcher(fetcher: typeof fetch, timeoutMs: number) {
  return async (url: URL): Promise<JsonRecord> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(url, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': 'GHOST-AI/1.0 (live public data)' },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Upstream HTTP ${response.status}`);
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('Invalid upstream JSON');
      }
      return payload as JsonRecord;
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createLiveDataRouter(dependencies: LiveDataDependencies = {}) {
  const router = Router();
  const fetcher = dependencies.fetcher ?? fetch;
  const now = dependencies.now ?? Date.now;
  const getJson = createJsonFetcher(fetcher, dependencies.timeoutMs ?? 8_000);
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
      const geocodeUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
      geocodeUrl.searchParams.set('name', city);
      geocodeUrl.searchParams.set('count', '1');
      geocodeUrl.searchParams.set('language', 'en');
      geocodeUrl.searchParams.set('format', 'json');
      const geocode = await getJson(geocodeUrl);
      const locations = Array.isArray(geocode.results) ? geocode.results : [];
      const location = asRecord(locations[0]);
      const latitude = finiteNumber(location.latitude);
      const longitude = finiteNumber(location.longitude);
      const name = cleanText(location.name, 100);
      if (!name || latitude === undefined || longitude === undefined ||
          latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        res.status(404).json({ error: 'No matching location was found.' });
        return;
      }

      const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
      weatherUrl.searchParams.set('latitude', String(latitude));
      weatherUrl.searchParams.set('longitude', String(longitude));
      weatherUrl.searchParams.set('current', [
        'temperature_2m', 'relative_humidity_2m', 'apparent_temperature',
        'is_day', 'precipitation', 'rain', 'showers', 'weather_code',
        'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m',
      ].join(','));
      weatherUrl.searchParams.set('daily', [
        'temperature_2m_max', 'temperature_2m_min',
        'precipitation_probability_max', 'sunrise', 'sunset',
      ].join(','));
      weatherUrl.searchParams.set('forecast_days', '3');
      weatherUrl.searchParams.set('timezone', 'auto');
      const weather = await getJson(weatherUrl);
      const current = asRecord(weather.current);
      const daily = asRecord(weather.daily);
      const result: Record<string, unknown> = {
        status: 'ok',
        provider: 'open-meteo',
        location: {
          name,
          admin1: cleanText(location.admin1, 100) || undefined,
          country: cleanText(location.country, 100) || undefined,
          latitude,
          longitude,
          timezone: cleanText(weather.timezone, 80) || undefined,
        },
        current,
        daily,
        units: {
          current: asRecord(weather.current_units),
          daily: asRecord(weather.daily_units),
        },
        retrievedAt: new Date(now()).toISOString(),
        attribution: 'Weather data by Open-Meteo (CC BY 4.0).',
      };
      store(key, result, 10 * 60_000);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ ...result, cache: 'miss' });
    } catch {
      res.status(502).json({ error: 'Live weather data is temporarily unavailable.' });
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
      const newsUrl = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
      newsUrl.searchParams.set('query', query);
      newsUrl.searchParams.set('mode', 'ArtList');
      newsUrl.searchParams.set('format', 'json');
      newsUrl.searchParams.set('maxrecords', '10');
      newsUrl.searchParams.set('timespan', '24h');
      newsUrl.searchParams.set('sort', 'DateDesc');
      const payload = await getJson(newsUrl);
      const articles = Array.isArray(payload.articles) ? payload.articles : [];
      const results = articles.slice(0, 10).flatMap((raw) => {
        const article = asRecord(raw);
        const title = cleanText(article.title, 300);
        const urlValue = cleanText(article.url, 1000);
        if (!title || !urlValue) return [];
        let parsed: URL;
        try { parsed = new URL(urlValue); } catch { return []; }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return [];
        return [{
          title,
          url: parsed.toString(),
          domain: cleanText(article.domain, 150) || parsed.hostname,
          publishedAt: cleanText(article.seendate, 40) || undefined,
          language: cleanText(article.language, 20) || undefined,
          sourceCountry: cleanText(article.sourcecountry, 80) || undefined,
        }];
      });
      const result: Record<string, unknown> = {
        status: 'ok',
        provider: 'GDELT DOC 2.0',
        query,
        window: 'last 24 hours',
        retrievedAt: new Date(now()).toISOString(),
        resultCount: results.length,
        articles: results,
        limitations: [
          'News results are discovery leads; read the linked publisher report before relying on a claim.',
          'Coverage and publication timestamps depend on the upstream index.',
          'This endpoint searches the last 24 hours and does not guarantee exhaustive coverage.',
        ],
      };
      store(key, result, 5 * 60_000);
      res.setHeader('Cache-Control', 'private, max-age=120');
      res.json({ ...result, cache: 'miss' });
    } catch {
      res.status(502).json({ error: 'Live news data is temporarily unavailable.' });
    }
  });

  return router;
}
