import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAccountSession } from '@/features/accounts/accountService';
import { identityFromAccount } from '@/features/access/accountIdentity';
import { WorkspaceGuard } from '@/features/access/Workspace';
import { grantedAccountRoles, roleLabels, type AccountRole } from '@/features/access/roles';
import { usePageSEO } from '@/hooks/usePageSEO';
import { walletSource } from './service';
import { PayoutPanel } from './PayoutPanel';
import { payoutSource, mayRequestPayout } from './payoutSource';
import { WalletPanel } from './WalletPanel';

export default function WalletRoute({ workspace }: { workspace?: AccountRole }) {
  usePageSEO({ title: 'Your recorded wallet', noIndex: true });
  const state = useAccountSession();
  const identity = identityFromAccount(state);
  const [params, setParams] = useSearchParams();
  const grants = grantedAccountRoles(identity?.roles ?? []);
  const requested = workspace ?? params.get('workspace');
  const role = requested ?? (grants.length === 1 ? grants[0] : undefined);
  const payouts = useMemo(() => payoutSource(role ?? ''), [role]);
  const source = useMemo(() => walletSource(role ?? ''), [role]);
  if (identity && requested == null && grants.length > 1) return <div className="wallet-page"><main>
    <h1>Choose your wallet workspace</h1><p>Choose an assigned workspace to check your own wallet. Changing workspace does not combine balances or give access to another person’s wallet.</p>
    <div className="wallet-toolbar">{grants.map(grant => <button type="button" key={grant} onClick={() => setParams(current => { const next = new URLSearchParams(current); next.set('workspace', grant); return next; })}>{roleLabels[grant]}</button>)}</div>
    <Link className="wallet-link" to="/account">Return to your account</Link>
  </main></div>;
  const contextKey = `${identity?.userId ?? ''}:${role}:${state.revision}`;
  return <WorkspaceGuard role={role} feature="account.wallet">{role && <div className="wallet-page">
    <header><Link className="wallet-link" to="/account">Ayuzee · Your account</Link><h1>Your wallet</h1></header>
    <main><WalletPanel key={contextKey} contextKey={contextKey} source={source} /><PayoutPanel key={contextKey+':payouts'} source={payouts} contextKey={contextKey} ownerKey={`${identity?.userId}:${role}`} canRequest={mayRequestPayout(role)} /></main>
  </div>}</WorkspaceGuard>;
}
