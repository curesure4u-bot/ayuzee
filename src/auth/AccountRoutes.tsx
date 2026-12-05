import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, Eye, EyeOff, LayoutGrid, LoaderCircle, LockKeyhole, PanelsTopLeft, WifiOff } from 'lucide-react';
import { Link, Navigate, NavLink, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { AccountLoading } from '../ui/AccountLoading';
import { AccountEntryFrame } from '../ui/AccountEntryFrame';
import { PatientPortal } from '../patient/PatientPortal';
import { PractitionerPortal } from '../practitioner/PractitionerPortal';
import type { PractitionerRole } from '../practitioner/types';
import { entryDestination, isAdministrator, isEntryRole, isWorkspace, workspaceNames, type EntryRole, type Workspace } from './roles';
import type { AuthState, TotpFactor } from './session';
import { auth, authStore, runAuthMutation } from './supabase';
import { SignOut, VerifyFactorForm } from './AccountActions';

export default function AccountRoute({ view }: { view: 'sign-in' | 'chooser' | 'workspace' | 'patient' | PractitionerRole }) {
  const session = useSyncExternalStore(authStore.subscribe, authStore.getSnapshot);

  useEffect(() => {
    return () => { document.title = 'Ayuzee · Ayurveda care and practice'; };
  }, []);

  if (view === 'sign-in') return <SignIn session={session} />;
  if (view === 'chooser') return <ChooseWorkspace session={session} />;
  if (view === 'patient') return <PatientWorkspace session={session} />;
  if (view === 'doctor' || view === 'therapist') return <PractitionerWorkspace role={view} session={session} />;
  return <WorkspacePage session={session} />;
}

function AccountPage({ title, description, children, illustrated = false, back = '/#sign-in', backLabel = 'All sign-in options' }:
  { title: string; description?: string; children?: ReactNode; illustrated?: boolean; back?: string; backLabel?: string }) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    document.title = `${title} · Ayuzee`;
    main.current?.focus({ preventScroll: true });
  }, [title]);

  return <main id="main-content" ref={main} tabIndex={-1} className={illustrated ? 'site-width account-main account-entry-main' : 'site-width account-main'}>
    <Link className="account-back" to={back}><ArrowLeft size={17} aria-hidden="true" /> {backLabel}</Link>
    <AccountEntryFrame illustrated={illustrated}>
      <section className="account-card account-card-enter" aria-labelledby="account-title">
        <span className="account-mark"><LockKeyhole size={22} aria-hidden="true" /></span>
        <h1 id="account-title">{title}</h1>
        {description && <p className="account-description">{description}</p>}
        <AccountConnection />
        {children}
      </section>
    </AccountEntryFrame>
  </main>;
}

function AccountConnection() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  if (!auth) return null;
  return <p className="connection-status" role="status">{!online && <>
    <WifiOff size={18} aria-hidden="true" /> You’re offline. Reconnect before trying account actions again.
  </>}</p>;
}

function AccountStatus({ state }: { state: Extract<AuthState, { status: 'loading' | 'error' | 'unavailable' }> }) {
  const illustrated = useLocation().pathname.startsWith('/login/');
  if (state.status === 'loading') return <AccountLoading message={state.operation === 'sign-out' ? 'Signing out…' : 'Verifying your sign-in…'} />;
  if (state.status === 'unavailable') return <AccountPage title="Sign-in is unavailable" illustrated={illustrated} description="Account access is disabled in this preview." />;
  if (state.operation === 'sign-out') return <AccountPage title="Couldn’t sign out" illustrated={illustrated} description="Check your connection and try signing out again.">
    <SignOut />
  </AccountPage>;
  return <AccountPage title="Couldn’t verify access" illustrated={illustrated} description="Check your connection and try again.">
    <button className="button button-primary" type="button" onClick={() => void authStore.refresh()}>Try again</button>
    <SignOut />
  </AccountPage>;
}

function PasswordForm({ entry, unavailable }: { entry: EntryRole; unavailable: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const label = workspaceNames[entry];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy || unavailable) return;
    const clientAuth = auth;
    setBusy(true);
    setProblem('');
    try {
      const { error } = await runAuthMutation(() => clientAuth.signInWithPassword({ email: email.trim(), password }));
      if (error) {
        const message = error.status === 429
          ? 'Too many attempts. Wait a few minutes and try again.'
          : error.code === 'invalid_credentials'
            ? 'Check your email and password and try again.'
            : error.code === 'email_not_confirmed'
              ? 'Confirm your email before signing in.'
              : 'Sign-in could not be completed. Check your connection and try again.';
        setProblem(message);
      } else {
        setPassword('');
        await authStore.refresh();
      }
    } catch {
      setProblem('Sign-in could not be completed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return <AccountPage title={`${label} sign-in`} illustrated description={unavailable ? undefined : 'Use your existing Ayuzee email address and password.'}>
    {unavailable && <p className="form-notice" role="status"><LockKeyhole size={18} aria-hidden="true" /> Account access is disabled in this preview.</p>}
    <form className="account-form" onSubmit={submit} aria-busy={busy}>
      <div className="field">
        <label htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required
          aria-describedby={problem ? 'sign-in-error' : undefined}
          value={email} onChange={event => setEmail(event.target.value)} disabled={busy || unavailable} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <div className="password-field">
          <input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password"
            aria-describedby={problem ? 'sign-in-error' : undefined}
            required value={password} onChange={event => setPassword(event.target.value)} disabled={busy || unavailable} />
          <button className="password-toggle" type="button" aria-label={visible ? 'Hide password' : 'Show password'}
            disabled={unavailable} onClick={() => setVisible(value => !value)}>
            {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {problem && <p className="form-error" id="sign-in-error" role="alert"><CircleAlert size={18} aria-hidden="true" /> {problem}</p>}
      <button className="button button-primary submit-button" type="submit" disabled={busy || unavailable}>
        {busy ? 'Signing in…' : 'Sign in'}
        {busy ? <LoaderCircle className="button-spinner" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
      </button>
    </form>
    <span className="visually-hidden" role="status">{busy ? 'Signing in…' : ''}</span>
  </AccountPage>;
}

function VerifyFactor({ factors }: { factors: TotpFactor[] }) {
  const illustrated = useLocation().pathname.startsWith('/login/');
  return <AccountPage title="Verify your sign-in" illustrated={illustrated}><VerifyFactorForm factors={factors} /></AccountPage>;
}

function SignIn({ session }: { session: AuthState }) {
  const { entry } = useParams();
  if (!isEntryRole(entry)) return <Navigate to="/#sign-in" replace />;
  if (session.status === 'ready') return <Navigate to={entryDestination(entry, session.account.roles)} replace />;
  if (session.status === 'mfa') return <VerifyFactor factors={session.factors} />;
  if (session.status === 'loading' || session.status === 'error') return <AccountStatus state={session} />;
  return <PasswordForm key={entry} entry={entry} unavailable={session.status === 'unavailable'} />;
}

function RequireAccount({ session, entry = 'patient', children }: {
  session: AuthState;
  entry?: EntryRole;
  children: (roles: readonly Workspace[]) => ReactNode;
}) {
  switch (session.status) {
    case 'signed-out': return <Navigate to={`/login/${entry}`} replace />;
    case 'mfa': return <VerifyFactor factors={session.factors} />;
    case 'ready': return children(session.account.roles);
    default: return <AccountStatus state={session} />;
  }
}

function ChooseWorkspace({ session }: { session: AuthState }) {
  const [search] = useSearchParams();
  const from = search.get('from') ?? undefined;
  return <RequireAccount session={session} entry={isEntryRole(from) ? from : 'patient'}>{allRoles => {
    const roles = allRoles.filter(role => !isAdministrator(role));
    return (
    <AccountPage title="Your workspaces" description={roles.length
      ? 'Choose where you want to continue.'
      : 'This account has no active workspace. Contact Ayuzee support if you’re expecting access.'}>
      {isEntryRole(from) && entryDestination(from, roles).includes('?from=') &&
        <p className="form-notice" role="status">This account doesn’t have access to the {workspaceNames[from].toLowerCase()} portal.</p>}
      {!!roles.length && <ul className="workspace-list">
        {roles.map(role => <li key={role}><Link to={`/workspace/${role}`}>{workspaceNames[role]} <ArrowRight size={18} aria-hidden="true" /></Link></li>)}
      </ul>}
      <SignOut />
    </AccountPage>
    );
  }}</RequireAccount>;
}

function WorkspacePage({ session }: { session: AuthState }) {
  const { workspace } = useParams();
  if (!isWorkspace(workspace) || isAdministrator(workspace)) return <Navigate to="/workspaces" replace />;
  const entry = isEntryRole(workspace) ? workspace : 'patient';

  return <RequireAccount session={session} entry={entry}>{roles => roles.includes(workspace)
    ? <WorkspaceOverview workspace={workspace} />
    : <UnavailableWorkspace />}
  </RequireAccount>;
}

function PatientWorkspace({ session }: { session: AuthState }) {
  return <RequireAccount session={session}>{roles => session.status === 'ready' && roles.includes('patient')
    ? <PatientPortal key={session.account.userId} userId={session.account.userId}
      canSwitchWorkspace={roles.length > 1} signOut={<SignOut />} />
    : <UnavailableWorkspace />}
  </RequireAccount>;
}

function PractitionerWorkspace({ session, role }: { session: AuthState; role: PractitionerRole }) {
  return <RequireAccount session={session} entry={role}>{roles => session.status === 'ready' && roles.includes(role)
    ? <PractitionerPortal key={`${role}/${session.account.userId}`} role={role} userId={session.account.userId}
      canSwitch={roles.length > 1} signOut={<SignOut />} />
    : <UnavailableWorkspace />}
  </RequireAccount>;
}

function UnavailableWorkspace() {
  return <AccountPage title="This workspace is unavailable to your account" back="/workspaces" backLabel="Your workspaces">
    <Link className="button button-primary" to="/workspaces">View your workspaces <ArrowRight size={18} aria-hidden="true" /></Link>
    <SignOut />
  </AccountPage>;
}

function WorkspaceOverview({ workspace }: { workspace: Workspace }) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    document.title = `${workspaceNames[workspace]} workspace · Ayuzee`;
    main.current?.focus({ preventScroll: true });
  }, [workspace]);

  return <main id="main-content" className="site-width account-main workspace-main" tabIndex={-1} ref={main}>
    <div className="workspace-layout">
      <nav className="workspace-nav" aria-label="Workspace navigation">
        <NavLink to={`/workspace/${workspace}`} end><PanelsTopLeft size={18} aria-hidden="true" /> Overview</NavLink>
        <Link to="/workspaces"><LayoutGrid size={18} aria-hidden="true" /> Your workspaces</Link>
      </nav>
      <section className="account-card workspace-card" aria-labelledby="workspace-title">
        <div className="workspace-heading">
          <h1 id="workspace-title">{workspaceNames[workspace]} workspace</h1>
          <p className="workspace-status"><CircleCheck size={17} aria-hidden="true" /> Signed in</p>
        </div>
        <p className="account-description">Tools for this workspace will be added in a later release.</p>
        <AccountConnection />
        <SignOut />
      </section>
    </div>
  </main>;
}
