import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { SignOut, VerifyFactorForm } from '../auth/AccountActions';
import { auth, authStore, runAuthMutation } from '../auth/supabase';
import type { AuthState } from '../auth/session';
import { enableCustomer } from './data';
import type { StoreCustomer } from './types';

const defaultDestination = '/store/account';

export function storeDestination(value: string | null) {
  if (!value?.startsWith('/store/') || /[\\\u0000-\u0020]/.test(value)) return defaultDestination;
  const url = new URL(value, 'https://ayuzee.invalid');
  const allowed = /^\/store\/(?:account(?:\/(?:addresses|payments))?|cart|checkout|orders(?:\/[a-z0-9-]+(?:\/confirmation)?)?|wishlist|prescriptions|products(?:\/[a-z0-9-]+)?)(?:\/)?$/i;
  if (!allowed.test(url.pathname)) return defaultDestination;
  // The return page reads the order's status from the database.
  if (/\/confirmation\/?$/i.test(url.pathname)) return url.pathname;
  return `${url.pathname}${url.search}`;
}

export function storeSignIn(destination: string) {
  return `/store/sign-in?returnTo=${encodeURIComponent(storeDestination(destination))}`;
}

export function StoreSignedIn({ session, children }: { session: AuthState; children: ReactNode }) {
  const { pathname, search } = useLocation();
  if (session.status === 'ready') return children;
  if (session.status === 'mfa') return <Navigate replace to={storeSignIn(pathname + search)} />;
  if (session.status === 'loading') return <p className="store-panel" role="status">Verifying account…</p>;
  if (session.status === 'error') return <section className="store-panel"><h1>Couldn’t verify access</h1>
    <button className="button button-secondary" type="button" onClick={() => void authStore.refresh()}>Try again</button></section>;
  return <section className="store-panel store-form-panel"><h1>Sign in to continue</h1>
    <p>Use your Ayuzee account or create a customer account for shopping.</p>
    <Link className="button button-primary" to={storeSignIn(pathname + search)}>Sign in to Ayuzee Store</Link>
  </section>;
}

export function StoreSignIn({ session, register }: { session: AuthState; register: boolean }) {
  const [params] = useSearchParams();
  const destination = storeDestination(params.get('returnTo'));
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false);
  const hash = useLocation().hash;

  useEffect(() => {
    // Email confirmation completes at the provider. V2 then asks the customer to sign in.
    if (/access_token=|refresh_token=|error_description=/.test(hash)) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, [hash]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || lock.current) return;
    const service = auth;
    const values = new FormData(event.currentTarget);
    const email = String(values.get('email') ?? '').trim();
    const password = String(values.get('password') ?? '');
    lock.current = true;
    setBusy(true);
    setError('');
    setHint('');
    try {
      if (register) {
        const emailRedirectTo = new URL(storeSignIn(destination), window.location.origin).href;
        const result = await runAuthMutation(() => service.signUp({ email, password, options: { emailRedirectTo } }));
        if (result.error) throw result.error;
        setHint('Check your inbox to confirm your email. Then sign in to continue shopping.');
        if (result.data.session) await authStore.refresh();
      } else {
        const result = await runAuthMutation(() => service.signInWithPassword({ email, password }));
        if (result.error) throw result.error;
        await authStore.refresh();
      }
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? err.code : undefined;
      setError(code === 'email_not_confirmed' ? 'Confirm your email before signing in.'
        : code === 'invalid_credentials' ? 'Check your email and password and try again.'
        : register ? 'We couldn’t start registration. You can try signing in with your existing Ayuzee account.'
          : 'Sign-in could not be completed. Try again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (session.status === 'ready') return <Navigate to={destination} replace />;
  if (session.status === 'mfa') return <section className="store-panel store-form-panel">
    <h1>Verify your sign-in</h1><VerifyFactorForm factors={session.factors} />
  </section>;
  if (session.status === 'error') return <StoreSignedIn session={session}>{null}</StoreSignedIn>;
  return <section className="store-panel store-form-panel">
    <h1>{register ? 'Create a customer account' : 'Sign in to Ayuzee Store'}</h1>
    <p>{register ? 'Start shopping with your email address.' : 'Use your existing Ayuzee email and password.'}</p>
    {!auth && <p role="status">Store sign-in is currently unavailable.</p>}
    <form className="store-form" aria-busy={busy} onSubmit={submit}>
      <label>Email address<input type="email" name="email" autoComplete="username" required disabled={!auth || busy} /></label>
      <label>Password<input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'}
        minLength={register ? 8 : undefined} required disabled={!auth || busy} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {hint && <p role="status">{hint}</p>}
      <button className="button button-primary" disabled={!auth || busy || session.status === 'loading'}>
        {busy ? 'Working…' : register ? 'Create account' : 'Sign in'}
      </button>
    </form>
    <Link to={register ? storeSignIn(destination) : `/store/register?returnTo=${encodeURIComponent(destination)}`}>
      {register ? 'Already have an Ayuzee account? Sign in' : 'New to Ayuzee? Create a customer account'}
    </Link>
  </section>;
}

export function CustomerSetup({ onReady }: { onReady: (customer: StoreCustomer) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    if (!name) return setError('Enter the name you want to use for shopping.');
    setBusy(true);
    setError('');
    try { onReady(await enableCustomer(name)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Your shopping profile could not be saved.'); }
    finally { setBusy(false); }
  }
  return <section className="store-panel store-form-panel">
    <h1>Set up your shopping profile</h1>
    <p>Your shopping profile uses the Ayuzee account you signed in with.</p>
    <form className="store-form" onSubmit={submit}>
      <label>Full name<input name="name" autoComplete="name" required maxLength={120} disabled={busy} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Continue to the store'}</button>
    </form>
    <SignOut blocked={busy} />
  </section>;
}
