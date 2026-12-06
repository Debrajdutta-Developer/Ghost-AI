import { Router } from 'express';

export interface SearchResult {
  title: string;
  url: string;
  description: string;
  publishedAt?: string;
  age?: string;
}

export interface WebSearchDependencies {
  apiKey?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

const ENDPOINT = 'https://api.search.brave.com/res/v1/web/search';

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
    const url = new URL(ENDPOINT);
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
      }];
    });
  } finally {
    clearTimeout(timer);
  }
}

export function createWebSearchRouter(deps: WebSearchDependencies = {}) {
  const router = Router();
  const fetcher = deps.fetcher ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 8_000;
  const windows = new Map<string, { start: number; count: number }>();

  router.get('/', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const countRaw = typeof req.query.count === 'string' ? Number(req.query.count) : 8;
    if (query.length < 2 || query.length > 200) {
      res.status(400).json({ error: 'q must contain 2 to 200 characters.' });
      return;
    }
    if (!Number.isInteger(countRaw) || countRaw < 1 || countRaw > 10) {
      res.status(400).json({ error: 'count must be an integer from 1 to 10.' });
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

    if (!deps.apiKey) {
      res.status(503).json({ error: 'Web search is not configured on this server.' });
      return;
    }

    try {
      const results = await searchBraveWeb(query, deps.apiKey, fetcher, timeoutMs, countRaw);
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.json({ query, provider: 'brave-search', results, resultCount: results.length });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      res.status(message.includes('rate limit') ? 429 : 504).json({
        error: message.includes('rate limit') ? message : 'Search timed out or returned an invalid response.',
      });
    } finally {
      // The reusable helper owns and clears its upstream timeout.
    }
  });

  return router;
}
