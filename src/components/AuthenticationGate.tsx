import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { getNeonAuthConfigurationError, getNeonBearerToken, neonAuthClient } from '../cloud-mesh/client/neon-auth-client';

const AuthUserContext = createContext<string | null>(null);

export function useAuthUserId(): string | null {
  return useContext(AuthUserContext);
}

type Props = { children: ReactNode };

export function AuthenticationGate({ children }: Props) {
  const authConfigured = Boolean(neonAuthClient);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(authConfigured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!neonAuthClient) return;
    let active = true;
    void neonAuthClient.getSession().then(async result => {
      if (!active) return;
      if (result.error) {
        setError(result.error.message || 'Unable to check authentication session.');
      } else if (result.data?.user?.email && typeof result.data.user.id === 'string' && result.data.user.id.length > 0) {
        try {
          await getNeonBearerToken();
          if (active) {
            setSignedInEmail(result.data.user.email);
            setSignedInUserId(result.data.user.id);
          }
        } catch (cause) {
          if (active) setError(cause instanceof Error ? cause.message : 'Authentication session is invalid.');
        }
      }
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Unable to check authentication session.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!neonAuthClient) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = mode === 'sign-in'
        ? await neonAuthClient.signIn.email({ email, password })
        : await neonAuthClient.signUp.email({ email, password, name });
      if (result.error) throw new Error(result.error.message);
      const session = await neonAuthClient.getSession();
      if (session.error) throw new Error(session.error.message);
      if (!session.data?.user?.email) {
        setNotice('Account created. Verify your email, then sign in.');
        return;
      }
      if (typeof session.data.user.id !== 'string' || session.data.user.id.length === 0) {
        throw new Error('Authentication provider did not return a stable account ID.');
      }
      await getNeonBearerToken();
      setSignedInEmail(session.data.user.email);
      setSignedInUserId(session.data.user.id);
      setPassword('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!neonAuthClient) return;
    setBusy(true);
    setError(null);
    try {
      const result = await neonAuthClient.signOut();
      if (result.error) throw new Error(result.error.message);
      setSignedInEmail(null);
      setSignedInUserId(null);
      setPassword('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-out failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!authConfigured) return <AuthUserContext.Provider value={null}>{children}</AuthUserContext.Provider>;
  if (loading) return <div className="min-h-screen grid place-items-center bg-white dark:bg-[#111111] text-sm text-slate-500">Checking secure session…</div>;
  if (!signedInEmail) {
    return (
      <main className="min-h-screen grid place-items-center bg-white dark:bg-[#111111] px-4 py-8 text-slate-900 dark:text-slate-100">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1D24] p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">GHOST AI</h1>
            <p className="mt-2 text-sm text-slate-500">Sign in to your secure research workspace.</p>
          </div>
          <div className="flex gap-4 text-sm">
            <button type="button" onClick={() => { setMode('sign-in'); setError(null); }} className={mode === 'sign-in' ? 'font-semibold underline' : 'text-slate-500'}>Sign in</button>
            <button type="button" onClick={() => { setMode('sign-up'); setError(null); }} className={mode === 'sign-up' ? 'font-semibold underline' : 'text-slate-500'}>Create account</button>
          </div>
          <form onSubmit={submit} className="space-y-3">
            {mode === 'sign-up' ? <label className="block text-sm">Name<input required autoComplete="name" value={name} onChange={event => setName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3" /></label> : null}
            <label className="block text-sm">Email<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3" /></label>
            <label className="block text-sm">Password<input required type="password" minLength={8} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3" /></label>
            {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
            {notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}
            <button disabled={busy} className="w-full min-h-11 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2 text-sm font-medium disabled:opacity-50">{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button>
          </form>
          {getNeonAuthConfigurationError() ? <p className="text-xs text-amber-700">{getNeonAuthConfigurationError()}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <>
      <AuthUserContext.Provider value={signedInUserId}>
        {children}
      </AuthUserContext.Provider>
      <div className="fixed bottom-3 right-3 z-[100] rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1D24] px-3 py-2 shadow-lg flex items-center gap-3 text-xs">
        <span className="max-w-[180px] truncate text-slate-600 dark:text-slate-300">{signedInEmail}</span>
        <button type="button" disabled={busy} onClick={() => void signOut()} className="font-semibold underline disabled:opacity-50">Sign out</button>
      </div>
      {error ? <div role="alert" className="fixed bottom-14 right-3 z-[100] rounded-lg bg-rose-100 text-rose-800 px-3 py-2 text-xs">{error}</div> : null}
    </>
  );
}
