import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  getNeonAuthConfigurationError,
  getNeonBearerToken,
  neonAuthClient,
  resendNeonEmailOtp,
  verifyNeonEmailOtp,
} from '../cloud-mesh/client/neon-auth-client';

const AuthUserContext = createContext<string | null>(null);

export function useAuthUserId(): string | null {
  return useContext(AuthUserContext);
}

type Props = { children: ReactNode };
const EMAIL_NOT_VERIFIED = /email.*(not|isn.t)\\s*verified/i;

export function AuthenticationGate({ children }: Props) {
  const authConfigured = Boolean(neonAuthClient);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [verificationPending, setVerificationPending] = useState(false);
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(authConfigured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function establishSession() {
    if (!neonAuthClient) throw new Error('Authentication unavailable.');
    let session = await neonAuthClient.getSession();
    if (session.error) throw new Error(session.error.message);
    // Some managed-auth configurations verify the address without creating
    // a session. Re-authenticate with the password retained in component state.
    if (!session.data?.user?.email && password) {
      const signIn = await neonAuthClient.signIn.email({ email, password });
      if (signIn.error) throw new Error(signIn.error.message);
      session = await neonAuthClient.getSession();
      if (session.error) throw new Error(session.error.message);
    }
    const user = session.data?.user;
    if (!user?.email || typeof user.id !== 'string' || user.id.length === 0) {
      throw new Error('Email verified, but no authenticated session was created. Please sign in.');
    }
    await getNeonBearerToken();
    setSignedInEmail(user.email);
    setSignedInUserId(user.id);
    setPassword('');
    setOtp('');
    setVerificationPending(false);
  }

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
        if (!EMAIL_NOT_VERIFIED.test(result.error.message || '')) throw new Error(result.error.message);
        await resendNeonEmailOtp(email);
        setVerificationPending(true);
        setOtp('');
        setNotice('Your email is not verified. A new 6-digit code has been sent.');
        return;
      }
      await establishSession();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!neonAuthClient) return;
    if (!/^\\d{6}$/.test(otp)) {
      setError('Enter the complete 6-digit verification code.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await verifyNeonEmailOtp(email, otp);
      await establishSession();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Email verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await resendNeonEmailOtp(email);
      setOtp('');
      setNotice('A new verification code has been sent. Check your inbox.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to resend verification code.');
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
      setVerificationPending(false);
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
          {!verificationPending ? (
            <>
              <div className="flex gap-4 text-sm">
                <button type="button" onClick={() => { setMode('sign-in'); setError(null); setNotice(null); }} className={mode === 'sign-in' ? 'font-semibold underline' : 'text-slate-500'}>Sign in</button>
                <button type="button" onClick={() => { setMode('sign-up'); setError(null); setNotice(null); }} className={mode === 'sign-up' ? 'font-semibold underline' : 'text-slate-500'}>Create account</button>
              </div>
              <form onSubmit={submit} className="space-y-3">
                {mode === 'sign-up' ? <label className="block text-sm">Name<input required autoComplete="name" value={name} onChange={event => setName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3" /></label> : null}
                <label className="block text-sm">Email<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3" /></label>
                <label className="block text-sm">Password<input required type="password" minLength={8} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3" /></label>
                {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
                {notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}
                <button disabled={busy} className="w-full min-h-11 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2 text-sm font-medium disabled:opacity-50">{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button>
              </form>
            </>
          ) : (
            <form onSubmit={verifyCode} className="space-y-3">
              <p className="text-sm text-slate-500">Enter the 6-digit code sent to <strong>{email}</strong>.</p>
              <label className="block text-sm">Email verification code
                <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={event => setOtp(event.target.value.replace(/\\D/g, '').slice(0, 6))} className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-center text-xl tracking-[0.4em]" />
              </label>
              {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
              {notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}
              <button disabled={busy || otp.length !== 6} className="w-full min-h-11 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2 text-sm font-medium disabled:opacity-50">{busy ? 'Verifying…' : 'Verify email'}</button>
              <button type="button" disabled={busy} onClick={() => void resendCode()} className="w-full text-sm underline disabled:opacity-50">Resend code</button>
              <button type="button" disabled={busy} onClick={() => { setVerificationPending(false); setOtp(''); setError(null); setNotice(null); setPassword(''); }} className="w-full text-sm text-slate-500 underline disabled:opacity-50">Back to sign in</button>
            </form>
          )}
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
