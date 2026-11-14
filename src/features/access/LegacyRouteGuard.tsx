import { type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAccountSession } from '../accounts/accountService';
import { identityFromAccount } from './accountIdentity';
import { mayEnterRoute, routePolicy, hospitalRouteModule } from './routePolicy';
import { useHospitalMembership } from './useHospitalMembership';
function Denied({ loading = false }: { loading?: boolean }) { return <main className="workspace-message"><section><h1>{loading ? 'Checking your access' : 'This area is not available'}</h1><p role={loading ? 'status' : undefined}>{loading ? 'Checking your current account and assignment…' : 'Choose an area assigned to your account. No private records have been loaded.'}</p><Link to="/account">Return to your account</Link></section></main>; }
function HospitalBoundary({ children }: { children: ReactNode }) { const scope = useHospitalMembership(), { pathname } = useLocation(), module = hospitalRouteModule(pathname); return scope.loading ? <Denied loading/> : scope.selected && !scope.error && module && (module === 'overview' || scope.selected.modules.some(item => item === module)) ? <>{children}</> : <Denied/>; }
export default function LegacyRouteGuard({ children }: { children: ReactNode }) {
  const state = useAccountSession(), { pathname } = useLocation();
  const rule = routePolicy(pathname);
  if (rule.kind === 'hospital') return <HospitalBoundary>{children}</HospitalBoundary>;
  if (state.loading) return <Denied loading/>;
  return mayEnterRoute(identityFromAccount(state), pathname) ? <>{children}</> : <Denied/>;
}
