import { z } from 'zod';
import { accountRoles, grantedAccountRoles } from '../access/roles';

const projectionSchema = z.object({
  user_id: z.string().uuid(),
  roles: z.array(z.enum(accountRoles)).max(accountRoles.length),
}).strict();

type RoleTransport = () => PromiseLike<{ data: unknown; error: unknown }>;

export function createEffectiveRoleSource(transport: RoleTransport) {
  return async (expectedUserId: string) => {
    const result = await transport();
    if (result.error) throw result.error;
    const projection = projectionSchema.parse(result.data);
    if (projection.user_id !== expectedUserId) throw Error('Account projection owner changed');
    return grantedAccountRoles(projection.roles);
  };
}
