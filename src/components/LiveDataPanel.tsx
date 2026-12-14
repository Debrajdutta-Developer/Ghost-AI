import { useState } from 'react';
import { CloudSun, Newspaper, RefreshCw, ExternalLink } from 'lucide-react';

interface NewsArticle {
  title: string;
  url: string;
  domain: string;
  publishedAt?: string | null;
}
interface WeatherPayload {
  provider: string;
  timezone?: string | null;
  current: Record<string, number | string | boolean>;
  daily: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
  };
  attribution?: string;
}

export function LiveDataPanel() {
  const [open, setOpen] = useState(false);
  const [newsQuery, setNewsQuery] = useState('');
  const [location, setLocation] = useState('');
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [weather, setWeather] = useState<WeatherPayload | null>(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNews = async () => {
    if (newsQuery.trim().length < 2) return;
    setNewsLoading(true); setError(null);
    try {
      const response = await fetch(`/api/search/news?q=${encodeURIComponent(newsQuery.trim())}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Live news is unavailable.');
      setArticles(Array.isArray(body.articles) ? body.articles : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Live news is unavailable.');
    } finally { setNewsLoading(false); }
  };

  const loadWeather = async () => {
    if (location.trim().length < 2) return;
    setWeatherLoading(true); setError(null);
    try {
      const response = await fetch(`/api/search/weather?location=${encodeURIComponent(location.trim())}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Weather is unavailable.');
      setWeather(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Weather is unavailable.');
    } finally { setWeatherLoading(false); }
  };

  const temperature = weather?.current.temperature_2m;
  const feelsLike = weather?.current.apparent_temperature;
  const humidity = weather?.current.relative_humidity_2m;
  const wind = weather?.current.wind_speed_10m;

  return (
    <section className="w-full max-w-3xl mx-auto px-3 sm:px-6 pb-2">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}
        className="inline-flex min-h-[36px] items-center gap-2 rounded-xl px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
        <CloudSun className="h-4 w-4" aria-hidden="true" />
        Live data
        <span className="text-slate-400">News · Weather</span>
      </button>
      {open && (
        <div className="mt-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#191C23] p-3 sm:p-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200" htmlFor="ghost-live-news">Live news search</label>
              <div className="flex gap-2">
                <input id="ghost-live-news" value={newsQuery} onChange={(event) => setNewsQuery(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') void loadNews(); }}
                  placeholder="e.g. India technology" className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111318] px-3 py-2 text-sm outline-none focus:border-blue-500" />
                <button type="button" onClick={() => void loadNews()} disabled={newsLoading || newsQuery.trim().length < 2}
                  className="min-h-[40px] rounded-xl bg-slate-900 dark:bg-slate-100 px-3 text-white dark:text-slate-900 disabled:opacity-50">
                  {newsLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Newspaper className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200" htmlFor="ghost-live-weather">Weather by place</label>
              <div className="flex gap-2">
                <input id="ghost-live-weather" value={location} onChange={(event) => setLocation(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') void loadWeather(); }}
                  placeholder="Enter city or town" className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111318] px-3 py-2 text-sm outline-none focus:border-blue-500" />
                <button type="button" onClick={() => void loadWeather()} disabled={weatherLoading || location.trim().length < 2}
                  className="min-h-[40px] rounded-xl bg-slate-900 dark:bg-slate-100 px-3 text-white dark:text-slate-900 disabled:opacity-50">
                  {weatherLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CloudSun className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
          {error && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          {weather && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#111318] p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{location} · Current weather</span>
                <span className="text-2xl font-semibold tabular-nums">{typeof temperature === 'number' ? `${Math.round(temperature)}°C` : '—'}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Feels like {typeof feelsLike === 'number' ? `${Math.round(feelsLike)}°C` : '—'} · Humidity {typeof humidity === 'number' ? `${humidity}%` : '—'} · Wind {typeof wind === 'number' ? `${Math.round(wind)} km/h` : '—'}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(weather.daily.time ?? []).slice(0, 3).map((day, index) => (
                  <div key={day} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-center">
                    <p className="text-[11px] text-slate-500">{day}</p>
                    <p className="mt-1 text-xs font-medium">{Math.round(weather.daily.temperature_2m_max?.[index] ?? 0)}° / {Math.round(weather.daily.temperature_2m_min?.[index] ?? 0)}°</p>
                    <p className="text-[10px] text-slate-500">Rain {weather.daily.precipitation_probability_max?.[index] ?? '—'}%</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-slate-500">{weather.attribution ?? 'Weather data by Open-Meteo'}</p>
            </div>
          )}
          {articles.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Recent coverage · {articles.length} results</p>
              {articles.map((article) => (
                <a key={article.url} href={article.url} target="_blank" rel="noopener noreferrer"
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 hover:bg-slate-50 dark:hover:bg-[#20242D]">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{article.title}</span>
                    <span className="mt-1 block text-[11px] text-slate-500">{article.domain}{article.publishedAt ? ` · ${article.publishedAt}` : ''}</span>
                  </span>
                  <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                </a>
              ))}
              <p className="text-[10px] text-slate-500">News coverage is not independently verified fact. Check important claims across multiple sources.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
