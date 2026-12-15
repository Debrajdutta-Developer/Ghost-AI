import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { neonAuthClient, getNeonAuthConfigurationError, getNeonBearerToken, resendNeonEmailOtp, verifyNeonEmailOtp } from '../cloud-mesh/client/neon-auth-client';

type ProviderId = 'github' | 'cloudflare' | 'google-drive' | 'neon' | 'render' | 'vercel';
type ApiTokenProviderId = 'cloudflare' | 'neon' | 'render' | 'vercel';
type ProviderEntry = {
  providerId: ProviderId;
  connected: boolean;
  grant: null | { id: string; scopes: string[]; expiresAt: string | null; account: string | null; connectedAt: string };
};

const apiBaseUrl = import.meta.env.VITE_CLOUD_MESH_API_BASE_URL?.trim().replace(/\/+$/, '');

async function workerRequest(path: string, init: RequestInit = {}) {
  if (!apiBaseUrl) throw new Error('Cloud-Mesh API URL is not configured for this frontend deployment.');
  const token = await getNeonBearerToken();
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    credentials: 'omit',
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    const code = typeof payload.error === 'string' ? payload.error : 'request_failed';
    throw new Error(code);
  }
  return payload;
}

export function ProviderConnectionsPanel() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [verificationPending, setVerificationPending] = useState(false);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [providers, setProviders] = useState<ProviderEntry[]>([]);
  const [cloudflareAccountId, setCloudflareAccountId] = useState('');
  const [neonOrgId, setNeonOrgId] = useState('');
  const [vercelTeamId, setVercelTeamId] = useState('');
  const [executingProvider, setExecutingProvider] = useState<ProviderId | null>(null);
  const [executionOutput, setExecutionOutput] = useState<string | null>(null);

  const refreshProviders = useCallback(async () => {
    const payload = await workerRequest('/api/v1/providers');
    setProviders(Array.isArray(payload.providers) ? payload.providers as ProviderEntry[] : []);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!neonAuthClient) { setLoading(false); return; }
    try {
      const result = await neonAuthClient.getSession();
      if (result.error) throw new Error(result.error.message);
      setSignedInEmail(result.data?.user?.email ?? null);
      if (result.data?.user) await refreshProviders();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load authentication session.');
    } finally {
      setLoading(false);
    }
  }, [refreshProviders]);

  useEffect(() => { void refreshSession(); }, [refreshSession]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('cloudMesh') === 'connected') {
      const provider = params.get('provider');
      setNotice(provider === 'github' ? 'GitHub connected.' : provider === 'google-drive' ? 'Google Drive connected.' : 'Provider connected.');
      params.delete('cloudMesh');
      params.delete('provider');
      const query = params.toString();
      window.history.replaceState({}, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
    }
  }, []);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!neonAuthClient) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      if (mode === 'sign-up') {
        const result = await neonAuthClient.signUp.email({ email, password, name });
        if (result.error) throw new Error(result.error.message);
        setVerificationPending(true);
        setOtp('');
        setNotice('A 6-digit verification code has been sent to your email. Enter it below.');
        return;
      }
      const result = await neonAuthClient.signIn.email({ email, password });
      if (result.error) {
        if (!/email.*(not|isn.t)\s*verified/i.test(result.error.message || '')) throw new Error(result.error.message);
        await resendNeonEmailOtp(email);
        setVerificationPending(true);
        setOtp('');
        setNotice('Your email is not verified. A new 6-digit code has been sent.');
        return;
      }
      const sessionResult = await neonAuthClient.getSession();
      if (sessionResult.error) throw new Error(sessionResult.error.message);
      const authenticatedEmail = sessionResult.data?.user?.email;
      if (!authenticatedEmail) throw new Error('Sign-in did not create an authenticated session.');
      setSignedInEmail(authenticatedEmail);
      setPassword('');
      await refreshProviders();
      setNotice('Signed in.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed.');
    } finally { setBusy(false); }
  }

  async function verifyEmailCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!neonAuthClient) return;
    if (!/^\d{6}$/.test(otp)) { setError('Enter the complete 6-digit code.'); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      await verifyNeonEmailOtp(email, otp);
      let sessionResult = await neonAuthClient.getSession();
      if (sessionResult.error) throw new Error(sessionResult.error.message);
      if (!sessionResult.data?.user?.email && password) {
        const signInResult = await neonAuthClient.signIn.email({ email, password });
        if (signInResult.error) throw new Error(signInResult.error.message);
        sessionResult = await neonAuthClient.getSession();
        if (sessionResult.error) throw new Error(sessionResult.error.message);
      }
      const authenticatedEmail = sessionResult.data?.user?.email;
      if (!authenticatedEmail) throw new Error('Email verified. Please sign in to continue.');
      await getNeonBearerToken();
      setSignedInEmail(authenticatedEmail);
      setPassword('');
      setOtp('');
      setVerificationPending(false);
      await refreshProviders();
      setNotice('Email verified and signed in.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Email verification failed.');
    } finally { setBusy(false); }
  }

  async function resendEmailCode() {
    setBusy(true); setError(null); setNotice(null);
    try {
      await resendNeonEmailOtp(email);
      setOtp('');
      setNotice('A new verification code has been sent.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to resend verification code.');
    } finally { setBusy(false); }
  }

  async function connect(provider: ApiTokenProviderId, event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null); setNotice(null);
    try {
      const form = event.currentTarget;
      const values = new FormData(form);
      const body = provider === 'cloudflare'
        ? { accountId: cloudflareAccountId.trim(), apiToken: String(values.get('apiToken') ?? '') }
        : provider === 'neon'
          ? { orgId: neonOrgId.trim() || undefined, apiKey: String(values.get('apiKey') ?? '') }
          : provider === 'render'
            ? { apiKey: String(values.get('apiKey') ?? '') }
            : { accessToken: String(values.get('accessToken') ?? ''), teamId: vercelTeamId.trim() || undefined };
      form.reset();
      await workerRequest(`/api/v1/providers/${provider}/connect`, {
        method: 'POST', body: JSON.stringify(body),
      });
      await refreshProviders();
      const displayName = provider === 'cloudflare' ? 'Cloudflare' : provider === 'neon' ? 'Neon' : provider === 'render' ? 'Render' : 'Vercel';
      setNotice(`${displayName} connected. GHOST AI currently has read-only inventory capability.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Provider connection failed.');
    } finally {
      setBusy(false);
    }
  }

  async function connectOAuth(provider: 'github' | 'google-drive') {
    setBusy(true); setError(null); setNotice(null);
    try {
      const payload = await workerRequest(`/api/v1/providers/${provider}/connect`, { method: 'POST' });
      if (typeof payload.authorizationUrl !== 'string') throw new Error('authorization_url_missing');
      const target = new URL(payload.authorizationUrl);
      const validTarget = provider === 'github'
        ? target.origin === 'https://github.com' && target.pathname === '/login/oauth/authorize'
        : target.origin === 'https://accounts.google.com' && target.pathname === '/o/oauth2/v2/auth';
      if (!validTarget || target.username || target.password || target.hash) {
        throw new Error('unsafe_authorization_url');
      }
      window.location.assign(target.toString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'OAuth connection could not start.');
      setBusy(false);
    }
  }

  async function executeRead(provider: ProviderId) {
    const entry = providers.find(item => item.providerId === provider);
    if (!entry?.connected) return;
    setExecutingProvider(provider); setError(null); setExecutionOutput(null); setNotice(null);
    try {
      const request = provider === 'github'
        ? { capabilityId: 'github.user.profile.read', payload: { action: 'user.profile.read' } }
        : provider === 'google-drive'
          ? { capabilityId: 'google-drive.backups.list', payload: { action: 'backups.list', limit: 10 } }
          : provider === 'cloudflare'
            ? { capabilityId: 'cloudflare.pages.projects.list', payload: {
                action: 'pages.projects.list', accountId: entry.grant?.account ?? cloudflareAccountId.trim(), limit: 10,
              } }
            : provider === 'neon'
              ? { capabilityId: 'neon.projects.list', payload: {
                  action: 'projects.list', ...(entry.grant?.account ? { orgId: entry.grant.account } : {}),
                  limit: 10,
                } }
              : provider === 'render'
                ? { capabilityId: 'render.services.list', payload: { action: 'services.list', limit: 10 } }
                : { capabilityId: 'vercel.projects.list', payload: {
                    action: 'projects.list', ...(entry.grant?.account ? { teamId: entry.grant.account } : {}),
                    limit: 10,
                  } };
      const result = await workerRequest('/api/v1/providers/execute', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'ghost-ui-' + crypto.randomUUID() },
        body: JSON.stringify({ ...request, version: 1 }),
      });
      setExecutionOutput(JSON.stringify(result, null, 2));
      setNotice(`${provider} read-only request completed.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Read-only provider request failed.');
    } finally { setExecutingProvider(null); }
  }

  async function refreshOAuth(provider: 'github' | 'google-drive', grantId: string) {
    setBusy(true); setError(null); setNotice(null);
    try {
      await workerRequest(`/api/v1/providers/${provider}/${encodeURIComponent(grantId)}/refresh`, { method: 'POST' });
      await refreshProviders();
      setNotice(`${provider === 'github' ? 'GitHub' : 'Google Drive'} authorization refreshed.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Provider refresh failed.');
    } finally { setBusy(false); }
  }

  async function disconnect(provider: ProviderId, grantId: string) {
    setBusy(true); setError(null); setNotice(null);
    try {
      const payload = await workerRequest(`/api/v1/providers/${provider}/${encodeURIComponent(grantId)}/disconnect`, {
        method: 'POST', body: JSON.stringify({ confirm: true }),
      });
      await refreshProviders();
      setNotice(payload.providerTokenRevocationRequired
        ? 'Credential removed from Ghost AI vault. Revoke the original API key separately in its provider dashboard.'
        : 'Provider disconnected.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Provider disconnect failed.');
    } finally { setBusy(false); }
  }

  const configError = getNeonAuthConfigurationError();
  if (loading) return <p className="text-sm text-slate-500">Checking Neon Auth session…</p>;

  return (
    <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Cloud-Mesh provider connections</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Provider credentials are sent over HTTPS to the configured control plane and encrypted server-side. They are never saved in browser storage.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Connect only accounts you are authorized to manage. Follow each provider's age and account rules; if an adult account holder is required, a parent or guardian must manage that connection.
        </p>
      </div>

      {configError || !apiBaseUrl ? (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          {configError || 'Cloud-Mesh API URL is not configured. Connection controls remain disabled.'}
        </div>
      ) : null}

      {error ? <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error}</div> : null}
      {notice ? <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</div> : null}

      {!signedInEmail ? (verificationPending ? (
        <form onSubmit={verifyEmailCode} className="max-w-md space-y-3">
          <p className="text-sm text-slate-500">Enter the 6-digit code sent to <strong>{email}</strong>.</p>
          <label className="block text-sm">Email verification code
            <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 text-center text-xl tracking-[0.4em] dark:border-slate-700" />
          </label>
          <button disabled={busy || otp.length !== 6} className="min-h-11 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">{busy ? 'Verifying…' : 'Verify email'}</button>
          <button type="button" disabled={busy} onClick={() => void resendEmailCode()} className="w-full text-sm underline disabled:opacity-50">Resend code</button>
          <button type="button" disabled={busy} onClick={() => { setVerificationPending(false); setOtp(''); setPassword(''); setError(null); setNotice(null); }} className="w-full text-sm text-slate-500 underline">Back to sign in</button>
        </form>
      ) : (
        <form onSubmit={handleAuth} className="max-w-md space-y-3">
          <div className="flex gap-2 text-sm">
            <button type="button" onClick={() => setMode('sign-in')} className={mode === 'sign-in' ? 'font-semibold underline' : 'text-slate-500'}>Sign in</button>
            <button type="button" onClick={() => setMode('sign-up')} className={mode === 'sign-up' ? 'font-semibold underline' : 'text-slate-500'}>Create account</button>
          </div>
          {mode === 'sign-up' ? <label className="block text-sm">Name<input required value={name} onChange={e => setName(e.target.value)} autoComplete="name" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label> : null}
          <label className="block text-sm">Email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
          <label className="block text-sm">Password<input required type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
          <button disabled={busy || Boolean(configError)} className="min-h-11 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button>
        </form>
      )) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">Signed in as <strong>{signedInEmail}</strong></p>
        </div>
      )}

      {signedInEmail ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Connected providers</h3>
            <button type="button" onClick={() => void refreshProviders().catch(cause => setError(cause instanceof Error ? cause.message : 'Refresh failed.'))} disabled={busy} className="text-xs underline">Refresh</button>
          </div>
          <div className="space-y-2">
            {(['github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'] as const).map(id => {
              const entry = providers.find(item => item.providerId === id);
              return <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-[#13151A]">
                <span className="font-medium">{id}</span>
                <span className={entry?.connected ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}>{entry?.connected ? 'Connected' : 'Not connected'}</span>
                {entry?.grant ? <div className="flex flex-wrap gap-3">{entry.connected ? <button type="button" disabled={busy || executingProvider !== null} onClick={() => void executeRead(id)} className="text-xs underline disabled:opacity-50">{executingProvider === id ? 'Running…' : 'Run read-only check'}</button> : null}{(id === 'google-drive' || (id === 'github' && Boolean(entry.grant?.expiresAt))) ? <button type="button" disabled={busy} onClick={() => void refreshOAuth(id, entry.grant!.id)} className="text-xs underline disabled:opacity-50">Refresh</button> : null}<button type="button" disabled={busy} onClick={() => void disconnect(id, entry.grant!.id)} className="text-xs underline disabled:opacity-50">Disconnect</button></div> : null}
              </div>;
            })}
          </div>

          {executionOutput ? <pre className="max-h-64 overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-slate-100" aria-label="Read-only provider result">{executionOutput}</pre> : null}

          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Connect OAuth providers (read-only)</h3>
            <p className="text-xs text-slate-500">GitHub grants profile-read access only. Google Drive grants access to Ghost AI app-created backup files only. Neither connection enables provider writes.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy || !apiBaseUrl || providers.some(item => item.providerId === 'github' && item.connected)} onClick={() => void connectOAuth('github')} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-slate-700">Connect GitHub</button>
              <button type="button" disabled={busy || !apiBaseUrl || providers.some(item => item.providerId === 'google-drive' && item.connected)} onClick={() => void connectOAuth('google-drive')} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-slate-700">Connect Google Drive</button>
            </div>
          </div>

          <form onSubmit={event => void connect('cloudflare', event)} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Connect Cloudflare Pages (read-only)</h3>
            <label className="block text-sm">Cloudflare account ID<input required value={cloudflareAccountId} onChange={e => setCloudflareAccountId(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <label className="block text-sm">API token<input required type="password" name="apiToken" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <p className="text-xs text-slate-500">Use a narrowly scoped token with Cloudflare Pages Read for the selected account only.</p>
            <button disabled={busy || !apiBaseUrl} className="min-h-11 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">Connect Cloudflare</button>
          </form>

          <form onSubmit={event => void connect('neon', event)} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Connect Neon (read-only app capability)</h3>
            <label className="block text-sm">Organization ID (optional)<input value={neonOrgId} onChange={e => setNeonOrgId(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <label className="block text-sm">Neon API key<input required type="password" name="apiKey" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <p className="text-xs text-slate-500">Use a project-scoped key where available. The application exposes only approved read operations; Neon API key permissions themselves may be broader.</p>
            <button disabled={busy || !apiBaseUrl} className="min-h-11 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">Connect Neon</button>
          </form>
          <form onSubmit={event => void connect('render', event)} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Connect Render (read-only)</h3>
            <label className="block text-sm">Render API key<input required type="password" name="apiKey" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <p className="text-xs text-slate-500">Create a dedicated key with Services: Read permission only. GHOST AI lists service metadata and never reads environment-variable values.</p>
            <button disabled={busy || !apiBaseUrl} className="min-h-11 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">Connect Render</button>
          </form>

          <form onSubmit={event => void connect('vercel', event)} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Connect Vercel (read-only operations)</h3>
            <label className="block text-sm">Team ID (optional)<input value={vercelTeamId} onChange={e => setVercelTeamId(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <label className="block text-sm">Vercel access token<input required type="password" name="accessToken" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-3 dark:border-slate-700" /></label>
            <p className="text-xs text-slate-500">Use a dedicated token scoped to the intended account/team where available. GHOST AI only calls the project-list API; the token's own permissions may be broader.</p>
            <button disabled={busy || !apiBaseUrl} className="min-h-11 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">Connect Vercel</button>
          </form>

        </div>
      ) : null}
    </section>
  );
}
