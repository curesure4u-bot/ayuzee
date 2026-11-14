import { usePageSEO } from '@/hooks/usePageSEO';
import { supabase } from '@/integrations/supabase/client';
import { Link } from 'react-router-dom';
import { AccountShell } from './AccountShell';
import { accountStore, useAccountSession } from './accountService';
import { MfaPanel } from './MfaPanel';
import { createMfaSource } from './mfa';
const source = createMfaSource(supabase.auth.mfa, async () => { await accountStore.refresh(); });
export default function SecurityRoute() {
  usePageSEO({ title: 'Account security', noIndex: true });
  const state = useAccountSession();
  const allowed = state.session?.user.email_confirmed_at && state.account && !state.error && !state.loading;
  return <AccountShell title="Account security" description="Manage the authenticator for your own account.">
    {state.loading ? <p role="status">Checking your account…</p> : allowed ? <MfaPanel key={`${state.session?.user.id}:${state.revision}`} source={source} contextKey={`${state.session?.user.id}:${state.revision}`} /> : <p>Sign in with a confirmed account before managing account security.</p>}
    <Link className="account-button secondary" to="/account">Return to your account</Link>
  </AccountShell>;
}
