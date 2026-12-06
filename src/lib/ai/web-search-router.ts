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
