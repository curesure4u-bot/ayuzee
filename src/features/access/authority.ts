import { z } from 'zod';
import { hospitalRoles } from './roles';
const scopeModule = z.enum(['administration', 'reports', 'clinical', 'schedule', 'therapy', 'pharmacy', 'laboratory', 'registration', 'nursing', 'venues', 'services', 'finance']);
const membership = z.object({ id: z.string().uuid(), organization_id: z.string().uuid(), branch_id: z.string().uuid(), role: z.enum(hospitalRoles), modules: z.array(scopeModule).max(20), expires_at: z.string().datetime({ offset: true }) }).strict();
export type ScopedMembership = z.infer<typeof membership>;
export const operation = z.enum(['read', 'write', 'approve', 'export', 'sign', 'dispense', 'settle', 'verify', 'invite', 'revoke']);
export function createAuthoritySource(transport: (action: string, payload: Record<string, unknown>, signal?: AbortSignal) => Promise<{ data: unknown; error: unknown }>) {
  async function call(action: string, payload: Record<string, unknown>, signal?: AbortSignal) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const response = await transport(action, payload, signal);
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (response.error) throw Error('Your scoped permissions could not be checked.');
    return response.data;
  }
  return {
    async delegatedProbe(workspace: 'accounts_admin' | 'orders_admin', resourceId: string, requested: z.infer<typeof operation>, signal?: AbortSignal): Promise<boolean> { return z.object({ allowed: z.boolean() }).strict().parse(await call('delegated_probe', { workspace: z.enum(['accounts_admin', 'orders_admin']).parse(workspace), resource_id: z.string().uuid().parse(resourceId), operation: operation.parse(requested) }, signal)).allowed; },
    async memberships(signal?: AbortSignal, after?: string): Promise<ScopedMembership[]> { return z.object({ memberships: z.array(membership).max(100) }).strict().parse(await call('memberships', after ? { after: z.string().uuid().parse(after) } : {}, signal)).memberships; },
    // A probe is a UI hint only. A later mutation must repeat the private assertion
    // inside its database transaction after locking the actual resource.
    async probe(membershipId: string, resourceId: string, requested: z.infer<typeof operation>, signal?: AbortSignal): Promise<boolean> {
      const payload = { membership_id: z.string().uuid().parse(membershipId), resource_id: z.string().uuid().parse(resourceId), operation: operation.parse(requested) };
      return z.object({ allowed: z.boolean() }).strict().parse(await call('probe', payload, signal)).allowed;
    },
  };
}
