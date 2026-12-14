import { Router } from 'express';
import { searchOpenProviders } from './open-search-providers.ts';

export interface SearchResult {
  title: string;
  url: string;
  description: string;
  publishedAt?: string;
  age?: string;
  provider?: 'openalex' | 'crossref' | 'wikipedia' | 'brave-search';
}

export interface WebSearchDependencies {
  apiKey?: string;
  openAlexApiKey?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

const BRAVE_ENDPOINT = 'https://api.search.brave.com/res/v1/web/search';
const GDELT_ENDPOINT = 'https://api.gdeltproject.org/api/v2/doc/doc';
const OPEN_METEO_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const LIVE_CACHE_TTL_MS = 90_000;

type JsonRecord = Record<string, unknown>;

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

async function fetchJson(
  url: URL,
  fetcher: typeof fetch,
  timeoutMs: number,
): Promise<JsonRecord> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(response.status === 429 ? 'upstream_rate_limit' : 'upstream_unavailable');
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new Error('upstream_invalid_content_type');
    }
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('upstream_invalid_payload');
    }
    return payload as JsonRecord;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchBraveWeb(
  query: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
  timeoutMs = 8_000,
  count = 10,
): Promise<SearchResult[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 200) throw new Error('Search query must contain 2 to 200 characters.');
  if (!apiKey.trim()) throw new Error('Search API key is not configured.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = new URL(BRAVE_ENDPOINT);
    url.searchParams.set('q', normalized);
    url.searchParams.set('count', String(Math.max(1, Math.min(10, count))));
    url.searchParams.set('safesearch', 'moderate');
    const response = await fetcher(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'X-Subscription-Token': apiKey },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'Search provider rate limit reached.' : 'Search provider request failed.');
    const payload = await response.json() as {
      web?: { results?: Array<{ title?: string; url?: string; description?: string; page_age?: string; age?: string }> };
    };
    return (payload.web?.results ?? []).slice(0, Math.max(1, Math.min(10, count))).flatMap((item) => {
      if (typeof item.title !== 'string' || typeof item.url !== 'string') return [];
      let parsed: URL;
      try { parsed = new URL(item.url); } catch { return []; }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return [];
      return [{
        title: item.title.slice(0, 300),
        url: parsed.toString(),
        description: typeof item.description === 'string' ? item.description.slice(0, 1200) : '',
        ...(typeof item.page_age === 'string' ? { publishedAt: item.page_age.slice(0, 80) } : {}),
        ...(typeof item.age === 'string' ? { age: item.age.slice(0, 80) } : {}),
        provider: 'brave-search' as const,
      }];
    });
  } finally {
    clearTimeout(timer);
  }
}

export function createWebSearchRouter(deps: WebSearchDependencies = {}) {
  const router = Router();
  const fetcher = deps.fetcher ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 6_000;
  const windows = new Map<string, { start: number; count: number }>();
  const liveCache = new Map<string, CacheEntry>();
  let nextGdeltRequestAt = 0;

  router.get('/news', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (query.length < 2 || query.length > 120 || query.split('').some((character) => character.charCodeAt(0) < 32)) {
      res.status(400).json({ error: 'q must contain 2 to 120 printable characters.' });
      return;
    }

    const cacheKey = `news:${query.toLocaleLowerCase()}`;
    const cached = liveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(cached.value);
      return;
    }
    if (Date.now() < nextGdeltRequestAt) {
      res.status(429).json({ error: 'Live news provider is cooling down. Retry in a few seconds.' });
      return;
    }

    try {
      const url = new URL(GDELT_ENDPOINT);
      url.searchParams.set('query', query);
      url.searchParams.set('mode', 'ArtList');
      url.searchParams.set('format', 'json');
      url.searchParams.set('maxrecords', '10');
      url.searchParams.set('timespan', '24h');
      url.searchParams.set('sort', 'DateDesc');
      nextGdeltRequestAt = Date.now() + 5_000;
      const payload = await fetchJson(url, fetcher, timeoutMs);
      const rawArticles = Array.isArray(payload.articles) ? payload.articles : [];
      const articles = rawArticles.flatMap((raw) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
        const item = raw as JsonRecord;
        const title = readString(item.title);
        const rawUrl = readString(item.url);
        if (!title || !rawUrl) return [];
        let parsed: URL;
        try { parsed = new URL(rawUrl); } catch { return []; }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return [];
        return [{
          title: title.slice(0, 300),
          url: parsed.toString(),
          domain: readString(item.domain)?.slice(0, 160) ?? parsed.hostname,
          publishedAt: readString(item.seendate) ?? null,
          language: readString(item.language) ?? null,
          sourceCountry: readString(item.sourcecountry) ?? null,
        }];
      });
      const result = {
        query,
        provider: 'GDELT DOC 2.0',
        retrievedAt: new Date().toISOString(),
        window: '24h',
        articles,
        resultCount: articles.length,
        limitations: [
          'This endpoint returns news coverage, not independently verified facts.',
          'Article availability and language coverage depend on the upstream index.',
          'Open links and verify important claims against multiple reliable sources.',
        ],
      };
      liveCache.set(cacheKey, { expiresAt: Date.now() + LIVE_CACHE_TTL_MS, value: result });
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(result);
    } catch (error) {
      const rateLimited = error instanceof Error && error.message === 'upstream_rate_limit';
      res.status(rateLimited ? 503 : 502).json({
        error: rateLimited ? 'Live news provider is rate-limiting requests. Try again later.' : 'Live news is temporarily unavailable.',
      });
    }
  });

  router.get('/weather', async (req, res) => {
    const requestedLocation = typeof req.query.location === 'string' ? req.query.location.trim() : '';
    let latitude = typeof req.query.latitude === 'string' ? Number(req.query.latitude) : NaN;
    let longitude = typeof req.query.longitude === 'string' ? Number(req.query.longitude) : NaN;
    let resolvedLocation: string | null = null;

    if (requestedLocation) {
      if (requestedLocation.length < 2 || requestedLocation.length > 100 ||
        requestedLocation.split('').some((character) => character.charCodeAt(0) < 32)) {
        res.status(400).json({ error: 'location must contain 2 to 100 printable characters.' });
        return;
      }
      try {
        const geocodeUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
        geocodeUrl.searchParams.set('name', requestedLocation);
        geocodeUrl.searchParams.set('count', '1');
        geocodeUrl.searchParams.set('language', 'en');
        geocodeUrl.searchParams.set('format', 'json');
        const geocode = await fetchJson(geocodeUrl, fetcher, timeoutMs);
        const matches = Array.isArray(geocode.results) ? geocode.results : [];
        const match = matches[0] as JsonRecord | undefined;
        if (!match || typeof match.latitude !== 'number' || typeof match.longitude !== 'number') {
          res.status(404).json({ error: 'No matching place was found. Try a nearby city name.' });
          return;
        }
        latitude = match.latitude;
        longitude = match.longitude;
        resolvedLocation = [readString(match.name), readString(match.admin1), readString(match.country)].filter(Boolean).join(', ');
      } catch {
        res.status(502).json({ error: 'Place lookup is temporarily unavailable.' });
        return;
      }
    }

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      res.status(400).json({ error: 'Provide a valid location or latitude (-90..90) and longitude (-180..180).' });
      return;
    }

    const cacheKey = `weather:${latitude.toFixed(3)}:${longitude.toFixed(3)}`;
    const cached = liveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(cached.value);
      return;
    }

    try {
      const url = new URL(OPEN_METEO_ENDPOINT);
      url.searchParams.set('latitude', String(latitude));
      url.searchParams.set('longitude', String(longitude));
      url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m');
      url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max');
      url.searchParams.set('forecast_days', '3');
      url.searchParams.set('timezone', 'auto');
      const payload = await fetchJson(url, fetcher, timeoutMs);
      if (!payload.current || typeof payload.current !== 'object' || !payload.daily || typeof payload.daily !== 'object') {
        throw new Error('upstream_invalid_payload');
      }
      const result = {
        provider: 'Open-Meteo',
        retrievedAt: new Date().toISOString(),
        location: resolvedLocation,
        latitude: payload.latitude ?? latitude,
        longitude: payload.longitude ?? longitude,
        timezone: payload.timezone ?? null,
        current: payload.current,
        daily: payload.daily,
        attribution: 'Weather data by Open-Meteo',
        limitations: ['Forecasts are estimates and may change; check local official alerts for safety-critical decisions.'],
      };
      liveCache.set(cacheKey, { expiresAt: Date.now() + LIVE_CACHE_TTL_MS, value: result });
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(result);
    } catch {
      res.status(502).json({ error: 'Live weather is temporarily unavailable.' });
    }
  });

  router.get('/', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const countRaw = typeof req.query.count === 'string' ? Number(req.query.count) : 10;
    if (query.length < 2 || query.length > 200) {
      res.status(400).json({ error: 'q must contain 2 to 200 characters.' });
      return;
    }
    if (!Number.isInteger(countRaw) || countRaw < 1 || countRaw > 15) {
      res.status(400).json({ error: 'count must be an integer from 1 to 15.' });
      return;
    }

    const client = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const window = windows.get(client);
    if (window && now - window.start < 60_000 && window.count >= 20) {
      res.status(429).json({ error: 'Search rate limit exceeded. Try again shortly.' });
      return;
    }
    if (!window || now - window.start >= 60_000) windows.set(client, { start: now, count: 1 });
    else window.count += 1;

    try {
      const openResults = await searchOpenProviders(query, fetcher, timeoutMs, deps.openAlexApiKey);
      const braveResults = deps.apiKey
        ? await searchBraveWeb(query, deps.apiKey, fetcher, timeoutMs, Math.min(10, countRaw)).catch(() => [])
        : [];
      const unique = new Set<string>();
      const results = [...openResults, ...braveResults].filter((item) => {
        if (unique.has(item.url)) return false;
        unique.add(item.url);
        return true;
      }).slice(0, countRaw);
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.json({
        query,
        provider: 'open-public-apis',
        providers: [...new Set(results.map((item) => item.provider).filter(Boolean))],
        results,
        resultCount: results.length,
        limitations: [
          'OpenAlex and Crossref focus on scholarly metadata; Wikipedia is a general reference source, not a comprehensive web search engine.',
          'Providers are public services with their own availability and rate limits.',
          'Search results are discovery leads, not verified evidence.',
        ],
      });
    } catch {
      res.status(502).json({ error: 'Open search providers are temporarily unavailable.' });
    }
  });

  return router;
}
