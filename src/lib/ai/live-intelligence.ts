export type LiveDataKind = 'weather' | 'news';

export type LiveDataRequest =
  | { kind: 'weather'; city: string }
  | { kind: 'news'; query: string };

export interface LiveWeatherResult {
  status: 'ok';
  provider: 'open-meteo';
  location: { name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string };
  current: Record<string, unknown>;
  daily: Record<string, unknown>;
  units: { current: Record<string, unknown>; daily: Record<string, unknown> };
  retrievedAt: string;
  attribution: string;
}

export interface LiveNewsResult {
  status: 'ok';
  provider: 'GDELT DOC 2.0';
  query: string;
  window: 'last 24 hours';
  retrievedAt: string;
  resultCount: number;
  articles: Array<{ title: string; url: string; domain: string; publishedAt?: string; language?: string; sourceCountry?: string }>;
  limitations: string[];
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength) : '';
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

async function fetchJson(url: URL, fetcher: typeof fetch, timeoutMs: number): Promise<JsonRecord> {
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
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid upstream JSON');
    return payload as JsonRecord;
  } finally {
    clearTimeout(timer);
  }
}

export function detectLiveDataRequest(input: string): LiveDataRequest | null {
  const text = input.trim();
  if (!text) return null;
  const weather = /\b(weather|forecast|temperature|rainfall|rain|humidity|wind speed)\b|আবহাওয়া|আবহাওয়া|তাপমাত্রা|বৃষ্টির সম্ভাবনা|বৃষ্টি হবে|বাতাসের গতি/i.test(text);
  if (weather) {
    const englishCity = text.match(/\b(?:in|at|for|of)\s+([a-z][a-z .'-]{1,70}?)(?=\s+(?:today|tomorrow|now|currently|this week|weather|forecast|temperature|rain|humidity)\b|[?!.]|$)/i)?.[1];
    const bengaliCity = text.match(/([\u0980-\u09FF]{2,30}?)(?:র আবহাওয়া|র আবহাওয়া|এর আবহাওয়া|এর আবহাওয়া|তে আবহাওয়া|তে আবহাওয়া)/)?.[1];
    const city = cleanText(englishCity ?? bengaliCity ?? 'Kolkata', 100).replace(/[,.!?]+$/, '');
    return { kind: 'weather', city: city || 'Kolkata' };
  }

  const news = /\b(news|headlines|current affairs|breaking|latest updates|today's updates)\b|আজকের খবর|আজকের সংবাদ|সাম্প্রতিক খবর|সর্বশেষ খবর|খবর কী/i.test(text);
  if (news) {
    const topic = text.match(/\b(?:about|on|regarding)\s+(.+?)(?=[?!.]|$)/i)?.[1];
    const isIndia = /\b(india|indian|bharat)\b|ভারত|ভারতের/i.test(text);
    const query = cleanText(topic ?? (isIndia ? 'India' : 'India'), 120);
    return { kind: 'news', query: query || 'India' };
  }
  return null;
}

export async function retrieveLiveWeather(
  city: string, fetcher: typeof fetch = fetch, now: () => number = Date.now, timeoutMs = 8_000,
): Promise<LiveWeatherResult> {
  const geocodeUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
  geocodeUrl.searchParams.set('name', city);
  geocodeUrl.searchParams.set('count', '1');
  geocodeUrl.searchParams.set('language', 'en');
  geocodeUrl.searchParams.set('format', 'json');
  const geocode = await fetchJson(geocodeUrl, fetcher, timeoutMs);
  const locations = Array.isArray(geocode.results) ? geocode.results : [];
  const location = asRecord(locations[0]);
  const latitude = finiteNumber(location.latitude);
  const longitude = finiteNumber(location.longitude);
  const name = cleanText(location.name, 100);
  if (!name || latitude === undefined || longitude === undefined ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new Error('No matching location was found.');
  }
  const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
  weatherUrl.searchParams.set('latitude', String(latitude));
  weatherUrl.searchParams.set('longitude', String(longitude));
  weatherUrl.searchParams.set('current', [
    'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day',
    'precipitation', 'rain', 'showers', 'weather_code', 'cloud_cover',
    'pressure_msl', 'wind_speed_10m', 'wind_direction_10m',
  ].join(','));
  weatherUrl.searchParams.set('daily', [
    'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max', 'sunrise', 'sunset',
  ].join(','));
  weatherUrl.searchParams.set('forecast_days', '3');
  weatherUrl.searchParams.set('timezone', 'auto');
  const weather = await fetchJson(weatherUrl, fetcher, timeoutMs);
  return {
    status: 'ok',
    provider: 'open-meteo',
    location: {
      name,
      admin1: cleanText(location.admin1, 100) || undefined,
      country: cleanText(location.country, 100) || undefined,
      latitude, longitude,
      timezone: cleanText(weather.timezone, 80) || undefined,
    },
    current: asRecord(weather.current),
    daily: asRecord(weather.daily),
    units: { current: asRecord(weather.current_units), daily: asRecord(weather.daily_units) },
    retrievedAt: new Date(now()).toISOString(),
    attribution: 'Weather data by Open-Meteo (CC BY 4.0).',
  };
}

export async function retrieveLiveNews(
  query: string, fetcher: typeof fetch = fetch, now: () => number = Date.now, timeoutMs = 8_000,
): Promise<LiveNewsResult> {
  const newsUrl = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
  newsUrl.searchParams.set('query', query);
  newsUrl.searchParams.set('mode', 'ArtList');
  newsUrl.searchParams.set('format', 'json');
  newsUrl.searchParams.set('maxrecords', '10');
  newsUrl.searchParams.set('timespan', '24h');
  newsUrl.searchParams.set('sort', 'DateDesc');
  const payload = await fetchJson(newsUrl, fetcher, timeoutMs);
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
      title, url: parsed.toString(),
      domain: cleanText(article.domain, 150) || parsed.hostname,
      publishedAt: cleanText(article.seendate, 40) || undefined,
      language: cleanText(article.language, 20) || undefined,
      sourceCountry: cleanText(article.sourcecountry, 80) || undefined,
    }];
  });
  return {
    status: 'ok', provider: 'GDELT DOC 2.0', query, window: 'last 24 hours',
    retrievedAt: new Date(now()).toISOString(), resultCount: results.length, articles: results,
    limitations: [
      'News results are discovery leads; read the linked publisher report before relying on a claim.',
      'Coverage and publication timestamps depend on the upstream index.',
      'The 24-hour search window does not guarantee exhaustive coverage.',
    ],
  };
}
