import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAccountSession } from '../accounts/accountService';
import { WorkspaceGuard } from '../access/Workspace';
import { identityFromAccount } from '../access/accountIdentity';
import { grantedAccountRoles, roleLabels } from '../access/roles';
import { usePageSEO } from '@/hooks/usePageSEO';
import { profileSource } from './service';
import { ProfilePanel } from './ProfilePanel';
export default function ProfileRoute() {
  usePageSEO({ title: 'Your profile and professional access', noIndex: true });
  const state = useAccountSession(), identity = identityFromAccount(state), [params, setParams] = useSearchParams();
  const grants = grantedAccountRoles(identity?.roles ?? []), requested = params.get('workspace');
  const role = requested ?? (grants.length === 1 ? grants[0] : undefined);
  const source = useMemo(() => profileSource(role ?? ''), [role]);
  if (identity && requested === null && grants.length > 1) return <main className="wallet-page"><h1>Choose your profile workspace</h1><div className="wallet-toolbar">{grants.map(grant => <button key={grant} onClick={() => setParams({ workspace: grant })}>{roleLabels[grant]}</button>)}</div><Link to="/account">Your account</Link></main>;
  const context = `${identity?.userId}:${role}:${state.revision}`;
  return <WorkspaceGuard role={role} feature="account.profile"><main className="wallet-page"><header><h1>Your profile and access</h1><Link to="/account">Your account</Link></header><ProfilePanel key={context} source={source} contextKey={context} fullName={state.account?.fullName} /></main></WorkspaceGuard>;
}
