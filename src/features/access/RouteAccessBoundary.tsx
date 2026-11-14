import { lazy, Suspense, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { routePolicy } from './routePolicy';
const Guard = lazy(() => import('./LegacyRouteGuard'));
// The public branch never imports configured Auth or mounts protected effects.
export function RouteAccessBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return routePolicy(pathname).kind === 'public' ? <>{children}</> : <Suspense fallback={<p role="status">Checking route access…</p>}><Guard>{children}</Guard></Suspense>;
}
