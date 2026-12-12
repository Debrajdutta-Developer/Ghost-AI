import { useCallback, useEffect, useState } from 'react';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import { ProviderConnectionsPanel } from './ProviderConnectionsPanel';
import type { AIProvider, AIProviderStatus } from '../lib/ai/provider';
import type { ThemeMode } from '../lib/theme/theme';

interface SettingsPanelProps {
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  aiProvider: AIProvider;
  minReplicationsForDiscovery: number;
}

export function SettingsPanel({
  theme,
  onThemeChange,
  aiProvider,
  minReplicationsForDiscovery,
}: SettingsPanelProps) {
  const [status, setStatus] = useState<AIProviderStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const next = await aiProvider.getStatus();
      setStatus(next);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to read AI provider status.');
    } finally {
      setStatusLoading(false);
    }
  }, [aiProvider]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure appearance and inspect active server-side AI provider settings.
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Appearance</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Theme preference is persisted locally in your browser.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <button
            type="button"
            onClick={() => onThemeChange('light')}
            aria-pressed={theme === 'light'}
            className={`min-h-[48px] px-4 py-3 rounded-xl border flex items-center justify-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500/60 text-blue-700 dark:text-blue-300'
                : 'bg-slate-50 dark:bg-[#13151A] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Sun className="w-4 h-4" aria-hidden="true" />
            <span>Light</span>
          </button>

          <button
            type="button"
            onClick={() => onThemeChange('dark')}
            aria-pressed={theme === 'dark'}
            className={`min-h-[48px] px-4 py-3 rounded-xl border flex items-center justify-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500/60 text-blue-700 dark:text-blue-300'
                : 'bg-slate-50 dark:bg-[#13151A] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Moon className="w-4 h-4" aria-hidden="true" />
            <span>Dark</span>
          </button>
        </div>
      </section>

      {/* Server AI Provider Status (read-only) */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Server AI Provider
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Provider selection and API keys are managed strictly on the server via environment
              variables.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={statusLoading}
            aria-label="Refresh AI provider status"
            className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-[#232834] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {statusError ? (
          <div
            role="alert"
            className="p-3.5 rounded-xl text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60"
          >
            {statusError}
          </div>
        ) : statusLoading && !status ? (
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-4 w-64 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        ) : status ? (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#13151A] border border-slate-200/70 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Active provider</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {status.provider}
              </dd>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#13151A] border border-slate-200/70 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Configured model</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100 break-all">
                {status.model || 'Not set'}
              </dd>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#13151A] border border-slate-200/70 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Server credentials</dt>
              <dd
                className={`mt-1 font-medium ${
                  status.configured
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {status.configured ? 'Configured on server' : 'API key missing on server'}
              </dd>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#13151A] border border-slate-200/70 dark:border-slate-800">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Sandbox policy</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {status.sandboxMode}
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      <ProviderConnectionsPanel />

      {/* Scientific Integrity & Upcoming Capabilities */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Scientific Integrity & Workspace Scope
        </h2>
        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <li>
            Minimum independent replications required for Discovery acceptance:{' '}
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {minReplicationsForDiscovery}
            </span>
          </li>
          <li>
            Defensive-only cybersecurity enforcement is active across domain workflows and server
            API requests.
          </li>
          <li>
            Research conversations and theme preferences remain local to this browser. Cloud-Mesh provider grants are managed separately through authenticated server-side storage.
          </li>
        </ul>
      </section>
    </div>
  );
}
