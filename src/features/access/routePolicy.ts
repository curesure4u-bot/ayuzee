import { informationalRoutes } from '@/lib/previewPolicy';
import { accountRoles, isAccountRole, type AccountRole } from './roles';
import { isFeatureId, mayViewFeature, type PortalIdentity } from './policy';
export type RoutePolicy = { kind: 'public' | 'account' | 'hospital' | 'contained' } | { kind: 'roles'; roles: readonly AccountRole[]; feature?: string };
const adminRoles = accountRoles.filter(role => role === 'admin' || role.endsWith('_admin'));
export function routePolicy(input: string): RoutePolicy {
  let path: string;
  try { const value = new URL(input, 'https://routes.invalid'); if (value.origin !== 'https://routes.invalid') return { kind: 'contained' }; path = decodeURIComponent(value.pathname).replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/'; } catch { return { kind: 'contained' }; }
  if (path.includes('\\') || Array.from(path).some(character => character.charCodeAt(0) < 32)) return { kind: 'contained' };
  if (informationalRoutes.includes(path) || path === '/guides' || /^\/guides\/[a-z0-9-]+$/.test(path) || path === '/blog' || /^\/learning\/blogs(?:\/[^/]+)?$/.test(path) || /^\/doctors(?:\/[^/]+)?$/.test(path)) return { kind: 'public' };
  if (/^\/(?:auth(?:\/callback)?|login|reset-password)$/.test(path) || /^\/(?:doctor|student|therapist|venue|provider|manufacturer|admin|hms)\/auth$/.test(path)) return { kind: 'public' };
  if (path === '/shop/manage') return { kind: 'roles', roles: ['manufacturer', 'product_admin', 'admin', 'super_admin'] };
  if (path === '/shop/fulfilment' || path === '/shop/refunds') {
    return { kind: 'roles', roles: ['orders_admin', 'admin', 'super_admin'] };
  }
  if (['/shop/resolution', '/shop/prescription', '/shop/prescription-cart', '/checkout/orders'].includes(path)) return { kind: 'account' };
  if (/^\/shop(?:\/(?:orders|track|checkout|cart|prescriptions))(?:\/|$)/.test(path)) return { kind: 'account' };
  if (/^\/shop(?:\/[^/]+){0,2}$/.test(path)) return { kind: 'public' };
  if (path === '/learning' || /^\/learning\/courses\/[^/]+\/quiz$/.test(path)) return { kind: 'account' };
  if (/^\/(?:account(?:\/(?:profile|security))?|wallet|orders(?:\/[^/]+)?|cart|checkout|membership(?:\/[^/]+)?|feed(?:\/[^/]+)?|community|learning\/(?:courses|quizzes)(?:\/[^/]+)?)$/.test(path)) return { kind: 'account' };
  const workspace = /^\/workspace\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (workspace) return isAccountRole(workspace[1]) && (!workspace[2] || isFeatureId(workspace[2])) ? { kind: 'roles', roles: [workspace[1]], feature: workspace[2] } : { kind: 'contained' };
  if (/^\/hms(?:\/|$)/.test(path)) return { kind: 'hospital' };
  const family = /^\/(doctor|vaidya|homeo|student|therapist|provider|venue|manufacturer|dashboard)(?:\/|$)/.exec(path)?.[1];
  if (family) { const role = ({ doctor: 'doctor', vaidya: 'doctor', homeo: 'doctor', student: 'student', therapist: 'therapist', provider: 'provider', venue: 'venue_owner', manufacturer: 'manufacturer', dashboard: 'patient' } as const)[family as 'doctor']; return { kind: 'roles', roles: [role] }; }
  if (path === '/admin') return { kind: 'roles', roles: adminRoles };
  if (path.startsWith('/admin/')) {
    const area = path.split('/')[2];
    const delegated: [RegExp, AccountRole][] = [[/^(products?|catalog|manufacturers?)(-|$)/,'product_admin'],[/^(orders?|prescriptions?)(-|$)/,'orders_admin'],[/^(accounts?|finance|payouts?|wallets?|reconciliation)(-|$)/,'accounts_admin'],[/^(doctors?|credentials?|professional)(-|$)/,'doctor_admin'],[/^blogs?(-|$)/,'blog_admin'],[/^(content|feed|community)(-|$)/,'content_admin'],[/^support(-|$)/,'support_admin'],[/^ayush(-|$)/,'ayush_admin'],[/^(users?|roles?|permissions?|settings|access)(-|$)/,'super_admin']];
    const rule = delegated.find(([pattern]) => pattern.test(area)); return rule ? { kind: 'roles', roles: [rule[1]] } : { kind: 'contained' };
  }
  return { kind: 'contained' };
}
export function mayEnterRoute(identity: PortalIdentity | null, path: string): boolean {
  const rule = routePolicy(path);
  if (rule.kind === 'public') return true;
  if (!identity?.ready || !identity.userId) return false;
  if (rule.kind === 'account') return identity.roles.some(isAccountRole);
  if (rule.kind === 'roles') return rule.roles.some(role => identity.roles.includes(role) && (!rule.feature || mayViewFeature(identity, role, rule.feature)));
  // Hospital access is resolved by its independent membership adapter.
  return false;
}

export function hospitalRouteModule(pathname: string): string | null {
  const area = pathname.split('/')[2];
  if (!area) return 'overview';
  const modules: Record<string, string> = { clinical: 'clinical', doctor: 'clinical', opd: 'clinical', patients: 'clinical', schedule: 'schedule', nursing: 'nursing', ipd: 'nursing', laboratory: 'laboratory', lab: 'laboratory', pharmacy: 'pharmacy', stock: 'pharmacy', reception: 'registration', registration: 'registration', therapy: 'therapy', panchakarma: 'therapy', administration: 'administration', masters: 'administration', reports: 'reports', mis: 'reports', venues: 'venues', services: 'services', accounts: 'finance' };
  return Object.prototype.hasOwnProperty.call(modules, area) ? modules[area] : null;
}
