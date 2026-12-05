import { useState, type FormEvent } from 'react';
import { CircleAlert, LoaderCircle, LogOut, ShieldCheck } from 'lucide-react';
import { auth, authStore, runAuthMutation } from './supabase';
import type { TotpFactor } from './session';

export function SignOut({ blocked = false }: { blocked?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function signOut() {
    if (!auth || busy || blocked) return;
    const clientAuth = auth;
    setBusy(true);
    setProblem('');
    try {
      await runAuthMutation(async () => {
        authStore.beginSignOut();
        let succeeded = false;
        try {
          const { error } = await clientAuth.signOut({ scope: 'local' });
          if (error) throw error;
          succeeded = true;
        } finally {
          authStore.finishSignOut(succeeded);
        }
      });
    } catch {
      setProblem('Sign-out could not be completed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="sign-out">
    <button className="button button-secondary" type="button" disabled={busy || blocked} onClick={() => void signOut()}>
      {busy ? <LoaderCircle className="button-spinner" size={17} aria-hidden="true" /> : <LogOut size={17} aria-hidden="true" />}
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
    {problem && <p className="form-error" role="alert">{problem}</p>}
  </div>;
}

export function VerifyFactorForm({ factors }: { factors: TotpFactor[] }) {
  const [selectedId, setSelectedId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const factorId = factors.find(factor => factor.id === selectedId)?.id ?? factors[0]?.id;

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || !factorId || busy) return;
    const clientAuth = auth;
    setBusy(true);
    setProblem('');
    try {
      const { error } = await runAuthMutation(() => clientAuth.mfa.challengeAndVerify({ factorId, code: code.trim() }));
      if (error) throw error;
      setCode('');
      await authStore.refresh();
    } catch {
      setProblem('That code could not be verified. Try the current code from your authenticator app.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p className="account-description">{factorId ? 'Enter the six-digit code from your authenticator app.' : 'Contact your Ayuzee administrator to set up an authenticator app for this account.'}</p>
    {factorId && <form className="account-form" onSubmit={verify} aria-busy={busy}>
      {factors.length > 1 && <div className="field">
        <label htmlFor="factor">Authenticator</label>
        <select id="factor" value={factorId} disabled={busy} onChange={event => setSelectedId(event.target.value)}>
          {factors.map(factor => <option key={factor.id} value={factor.id}>{factor.name}</option>)}
        </select>
      </div>}
      <div className="field">
        <label htmlFor="code">Verification code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
          aria-describedby={problem ? 'verification-error' : undefined}
          maxLength={6} required value={code} disabled={busy} onChange={event => setCode(event.target.value)} />
      </div>
      {problem && <p className="form-error" id="verification-error" role="alert"><CircleAlert size={18} aria-hidden="true" /> {problem}</p>}
      <button className="button button-primary submit-button" type="submit" disabled={busy}>
        {busy ? 'Verifying…' : 'Verify'}
        {busy ? <LoaderCircle className="button-spinner" size={18} aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />}
      </button>
    </form>}
    <span className="visually-hidden" role="status">{busy ? 'Verifying your sign-in…' : ''}</span>
    <SignOut blocked={busy} />
  </>;
}
