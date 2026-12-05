export const workspaceNames = {
  patient: 'Patient',
  doctor: 'Doctor',
  therapist: 'Therapist',
  student: 'Student',
  provider: 'Service provider',
  venue_owner: 'Venue owner',
  manufacturer: 'Manufacturer',
  admin: 'Administrator',
  super_admin: 'Platform administrator',
  product_admin: 'Product administrator',
  blog_admin: 'Blog administrator',
  content_admin: 'Content administrator',
  orders_admin: 'Orders administrator',
  accounts_admin: 'Accounts administrator',
  doctor_admin: 'Doctor verification administrator',
  ayush_admin: 'AYUSH administrator',
  support_admin: 'Support administrator',
} as const;

export type Workspace = keyof typeof workspaceNames;

export const entryRoles = ['patient', 'doctor', 'therapist', 'student', 'provider', 'venue_owner'] as const;
export type EntryRole = (typeof entryRoles)[number];

export function isWorkspace(value: unknown): value is Workspace {
  return typeof value === 'string' && Object.hasOwn(workspaceNames, value);
}

export function isEntryRole(value: string | undefined): value is EntryRole {
  return entryRoles.some(role => role === value);
}

export function isAdministrator(role: Workspace): boolean {
  return role === 'admin' || role.endsWith('_admin');
}

export function readEffectiveRoles(value: unknown, accountId: string): Workspace[] {
  if (typeof value !== 'object' || !value || !('user_id' in value) || value.user_id !== accountId ||
      !('roles' in value) || !Array.isArray(value.roles) || !value.roles.every(role => typeof role === 'string')) {
    throw new Error('Account grants could not be verified.');
  }

  const roles = value.roles as string[];
  return (Object.keys(workspaceNames) as Workspace[]).filter(role => roles.includes(role));
}

export function entryDestination(entry: EntryRole, roles: readonly Workspace[]): string {
  return roles.includes(entry) ? `/workspace/${entry}` : `/workspaces?from=${entry}`;
}
