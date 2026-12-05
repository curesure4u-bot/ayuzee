import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { SignOut, VerifyFactorForm } from '../auth/AccountActions';
import { isAdministrator, type Workspace } from '../auth/roles';
import { auth, authStore, runAuthMutation } from '../auth/supabase';
import { StoreAdmin, type StoreAdminRequest } from '../store/StoreAdmin';
import { useStoreQuery } from '../store/use-store-query';
import { ThemeControl } from '../ui/ThemeControl';
import AdminWorkspace, { type AdminApplication, type AdminDecision, type AdminOverview } from './AdminWorkspace';
import '../styles.css';
import '../store/store.css';

async function request<T>(message: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const session = await auth?.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error('Sign in again to continue.');
  const timeout = AbortSignal.timeout(18000);
  const result = await fetch('/admin/api', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(message), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!result.ok) {
    if (result.status === 401 || result.status === 403) throw new Error('This operation requires an authorized administrator session.');
    if (result.status === 400) throw new Error('Review the application details and try again.');
    if (result.status === 409) throw new Error('The application changed. Reopen it and try again.');
    throw new Error('Administrative data is unavailable. Try again.');
  }
  return result.json() as Promise<T>;
}

const requestStore: StoreAdminRequest = (operation, args, signal) => request({ action: 'store', operation, args }, signal);

function Login() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const service = auth;
    const form = new FormData(event.currentTarget);
    setMessage('');
    setBusy(true);
    try {
      const result = await runAuthMutation(() => service.signInWithPassword({
        email: String(form.get('email') ?? '').trim(),
        password: String(form.get('password') ?? ''),
      }));
      if (result.error) throw result.error;
      await authStore.refresh();
    } catch { setMessage('Sign-in could not be completed. Check your credentials and try again.'); }
    finally { setBusy(false); }
  }
  return <form className="account-form" aria-busy={busy} onSubmit={submit}>
    <div className="field"><label htmlFor="admin-email">Work email</label><input id="admin-email" name="email" type="email" autoComplete="username" required disabled={!auth || busy} /></div>
    <div className="field"><label htmlFor="admin-password">Password</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required disabled={!auth || busy} /></div>
    {message && <p className="form-error" role="alert">{message}</p>}
    {!auth && <p role="status">Administrator sign-in is unavailable.</p>}
    <button className="button button-primary" disabled={!auth || busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
  </form>;
}

function Operations({ userId, roles }: { userId: string; roles: Workspace[] }) {
  const overview = useStoreQuery(userId, signal => request<AdminOverview>({ action: 'overview' }, signal));
  const [selection, setSelection] = useState<{ id: string; kind: string }>();
  const review = useStoreQuery(selection ? `${userId}/${selection.id}` : undefined, signal =>
    request<AdminApplication>({ action: 'review', id: selection?.id, kind: selection?.kind }, signal));
  const [decided, setDecided] = useState<AdminApplication>();
  const application = selection && decided?.id === selection.id && decided.kind === selection.kind ? decided : review.data ?? null;
  const central = roles.some(role => role === 'admin' || role === 'super_admin');
  const catalogue = central || roles.includes('product_admin');
  const orders = central || roles.includes('orders_admin');
  const commerceSections = [...(catalogue ? ['products', 'inventory'] as const : []), ...(orders ? ['orders'] as const : [])];

  async function decide(input: AdminDecision) {
    if (!selection || application?.id !== input.id || application.revision === undefined
      || input.revision !== undefined && input.revision !== application.revision) throw new Error('The application changed. Reopen it and try again.');
    const result = await request<AdminApplication>({
      action: input.decision, id: input.id, kind: selection.kind, revision: application.revision,
      source: input.source, remarks: input.remarks, checkName: 'checkName' in input ? input.checkName : undefined,
    });
    setDecided(result);
    overview.retry();
  }

  return <AdminWorkspace overview={overview.data ?? null} application={application} onDecide={decide}
    loading={overview.loading || review.loading} problem={overview.error || review.error ? 'Administrative data could not be loaded.' : undefined}
    onOpen={id => {
      const target = overview.data?.applications.find(item => item.id === id);
      if (target) { setDecided(undefined); setSelection({ id, kind: target.kind }); }
    }}
    onBack={() => { setSelection(undefined); setDecided(undefined); if (overview.error) overview.retry(); }}
    onSignOut={() => void signOut()}
    commerceSections={commerceSections} commerce={commerceSections.length ? <StoreAdmin accountId={userId} request={requestStore} /> : undefined} />;
}

async function signOut() {
  if (!auth) return;
  const client = auth;
  authStore.beginSignOut();
  let succeeded = false;
  try {
    const { error } = await runAuthMutation(() => client.signOut({ scope: 'local' }));
    succeeded = !error;
  } catch { /* The session status supplies the retry action. */ }
  finally { authStore.finishSignOut(succeeded); }
}

function AdminApp() {
  const state = useSyncExternalStore(authStore.subscribe, authStore.getSnapshot);
  if (state.status === 'ready' && state.account.roles.some(isAdministrator)) {
    return <Operations key={state.account.userId} userId={state.account.userId} roles={state.account.roles} />;
  }
  const title = state.status === 'mfa' ? 'Verify administrator sign-in'
    : state.status === 'ready' ? 'Administrative access unavailable' : 'Administrator sign-in';
  return <main className="site-width account-main" id="main-content">
    <div className="store-split"><span className="brand">ayuzee<span className="brand-dot">.</span></span><ThemeControl /></div>
    <section className="account-card" aria-labelledby="account-title">
      <span className="account-mark"><LockKeyhole size={22} aria-hidden="true" /></span>
      <h1 id="account-title">{title}</h1>
      {state.status === 'mfa' ? <VerifyFactorForm factors={state.factors} />
        : state.status === 'loading' ? <p role="status">Checking your session…</p>
          : state.status === 'ready' ? <><p>This account has no active administrative workspace.</p><SignOut /></>
            : state.status === 'error' ? <><p role="alert">Your session could not be verified.</p><button className="button button-secondary" onClick={() => void (state.operation === 'sign-out' ? signOut() : authStore.refresh())}>Try again</button></>
              : <Login />}
    </section>
  </main>;
}

const root = document.documentElement;
try {
  const stored = localStorage.getItem('ayuzee-color-theme');
  root.dataset.themePreference = stored === 'dark' || stored === 'light' ? stored : 'system';
} catch { root.dataset.themePreference = 'system'; }
root.dataset.theme = root.dataset.themePreference === 'system'
  ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : root.dataset.themePreference;

createRoot(document.getElementById('root')!).render(<BrowserRouter><AdminApp /></BrowserRouter>);
