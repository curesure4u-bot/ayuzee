import { features, mayEnterWorkspace, roleFeatures, type PortalIdentity } from './policy';
import { grantedAccountRoles, roleLabels, workspacePath } from './roles';
export function navigationWorkspace(identity: PortalIdentity | null, pathname: string, requested?: string | null) {
  const grants = grantedAccountRoles(identity?.ready ? identity.roles : []);
  const role = /^\/workspace\/([^/]+)(?:\/|$)/.exec(pathname)?.[1] ?? requested;
  if (role !== undefined && role !== null) return mayEnterWorkspace(identity, role) ? role : null;
  return grants.length === 1 ? grants[0] : null;
}
export function navigationEntries(identity: PortalIdentity | null, pathname: string, requested?: string | null) {
  const shared = [{ label: 'Home', path: '/' }, { label: 'About Ayuzee', path: '/about-us' }, { label: 'Help and guides', path: '/guides' }, { label: 'Contact Ayuzee', path: '/contact' }, { label: 'Public doctor directory', path: '/doctors' }];
  const role = navigationWorkspace(identity, pathname, requested);
  return !role ? [...shared, { label: identity?.ready ? 'Choose your workspace' : 'Sign in', path: identity?.ready ? '/account' : '/login' }] : [...shared, { label: roleLabels[role] + ' workspace', path: workspacePath(role) }, ...roleFeatures[role].map(feature => ({ label: features[feature].title, path: workspacePath(role) + '/' + feature }))];
}
