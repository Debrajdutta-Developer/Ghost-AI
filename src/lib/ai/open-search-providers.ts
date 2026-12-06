import type { SearchResult } from './web-search-router.ts';

type JsonRecord = Record<string, unknown>;

async function fetchJson(
  url: URL,
  fetcher: typeof fetch,
  timeoutMs: number,
  headers: Record<string, string> = {},
): Promise<JsonRecord> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}.`);
    const payload = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Provider returned an invalid response.');
    }
    return payload as JsonRecord;
  } finally {
    clearTimeout(timer);
  }
}

function text(value: unknown, max = 1200): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function safeHttps(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function searchOpenAlex(query: string, fetcher: typeof fetch, timeoutMs: number, apiKey?: string): Promise<SearchResult[]> {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', query);
  url.searchParams.set('per-page', '5');
  url.searchParams.set('select', 'id,doi,title,publication_date,authorships,primary_location');
  if (apiKey) url.searchParams.set('api_key', apiKey);
  const payload = await fetchJson(url, fetcher, timeoutMs, { 'User-Agent': 'GHOST-AI/0.1 (open research discovery)' });
  const results = Array.isArray(payload.results) ? payload.results : [];
  return results.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as JsonRecord;
    const title = text(item.title, 300);
    const url = safeHttps(item.doi) ?? safeHttps(item.id) ??
      safeHttps((item.primary_location as JsonRecord | null)?.landing_page_url);
    if (!title || !url) return [];
    const authors = Array.isArray(item.authorships)
      ? item.authorships.slice(0, 3).map((entry) => text((entry as JsonRecord)?.author && ((entry as JsonRecord).author as JsonRecord).display_name, 100)).filter(Boolean).join(', ')
      : '';
    return [{
      title,
      url,
      description: [authors, text(item.publication_date, 40), 'OpenAlex scholarly record'].filter(Boolean).join(' · '),
      ...(text(item.publication_date, 40) ? { publishedAt: text(item.publication_date, 40) } : {}),
      provider: 'openalex' as const,
    }];
  });
}

async function searchCrossref(query: string, fetcher: typeof fetch, timeoutMs: number): Promise<SearchResult[]> {
  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('query.bibliographic', query);
  url.searchParams.set('rows', '5');
  url.searchParams.set('select', 'DOI,title,published,publisher,author');
  const payload = await fetchJson(url, fetcher, timeoutMs, {
    'User-Agent': 'GHOST-AI/0.1 (public metadata discovery)',
  });
  const message = payload.message && typeof payload.message === 'object' ? payload.message as JsonRecord : {};
  const results = Array.isArray(message.items) ? message.items : [];
  return results.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as JsonRecord;
    const titleValue = Array.isArray(item.title) ? item.title[0] : item.title;
    const title = text(titleValue, 300);
    const doi = text(item.DOI, 200);
    const url = doi ? safeHttps(`https://doi.org/${doi}`) : undefined;
    if (!title || !url) return [];
    const authors = Array.isArray(item.author)
      ? item.author.slice(0, 3).map((author) => text((author as JsonRecord).family, 80)).filter(Boolean).join(', ')
      : '';
    const dateParts = ((item.published as JsonRecord | undefined)?.['date-parts']);
    const year = Array.isArray(dateParts) && Array.isArray(dateParts[0]) ? String(dateParts[0][0] ?? '') : '';
    return [{
      title,
      url,
      description: [authors, text(item.publisher, 120), 'Crossref DOI metadata'].filter(Boolean).join(' · '),
      ...(year ? { publishedAt: year } : {}),
      provider: 'crossref' as const,
    }];
  });
}

async function searchWikipedia(query: string, fetcher: typeof fetch, timeoutMs: number): Promise<SearchResult[]> {
  const url = new URL('https://en.wikipedia.org/w/rest.php/v1/search/page');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', '5');
  const payload = await fetchJson(url, fetcher, timeoutMs, { 'Api-User-Agent': 'GHOST-AI/0.1 (reference discovery)' });
  const pages = Array.isArray(payload.pages) ? payload.pages : [];
  return pages.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as JsonRecord;
    const key = text(item.key, 300);
    const title = text(item.title, 300);
    if (!key || !title || key.includes('..')) return [];
    return [{
      title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(key).replace(/%2F/gi, '/')}`,
      description: text(item.description || item.excerpt, 1200),
      provider: 'wikipedia' as const,
    }];
  });
}

/**
 * Card-free discovery through public scholarly/reference APIs.
 * Each provider is isolated: a failure does not prevent other providers returning results.
 * Search results are discovery leads, never verified evidence.
 */
export async function searchOpenProviders(
  query: string,
  fetcher: typeof fetch = fetch,
  timeoutMs = 6_000,
  openAlexApiKey?: string,
): Promise<SearchResult[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 200) {
    throw new Error('Search query must contain 2 to 200 characters.');
  }
  const settled = await Promise.allSettled([
    searchOpenAlex(normalized, fetcher, timeoutMs, openAlexApiKey),
    searchCrossref(normalized, fetcher, timeoutMs),
    searchWikipedia(normalized, fetcher, timeoutMs),
  ]);
  const results = settled.flatMap((entry) => entry.status === 'fulfilled' ? entry.value : []);
  const unique = new Set<string>();
  return results.filter((item) => {
    if (unique.has(item.url)) return false;
    unique.add(item.url);
    return true;
  }).slice(0, 15);
}
