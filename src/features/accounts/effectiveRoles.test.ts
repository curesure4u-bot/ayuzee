import { describe, expect, it } from 'vitest';
import { createEffectiveRoleSource } from './effectiveRoles';

const userId = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';

describe('effective workspace authority', () => {
  it('keeps every verified role and returns explicit workspace choices', async () => {
    const load = createEffectiveRoleSource(async () => ({
      data: { user_id: userId, roles: ['doctor', 'patient', 'doctor'] }, error: null,
    }));
    expect(await load(userId)).toEqual(['patient', 'doctor']);
  });

  it('rejects a late projection from a different account', async () => {
    const load = createEffectiveRoleSource(async () => ({
      data: { user_id: otherId, roles: ['admin'] }, error: null,
    }));
    await expect(load(userId)).rejects.toThrow('owner changed');
  });

  it('rejects unknown role names and unreviewed response fields', async () => {
    for (const data of [
      { user_id: userId, roles: ['finance_admin'] },
      { user_id: userId, roles: ['patient'], is_admin: true },
    ]) {
      const load = createEffectiveRoleSource(async () => ({ data, error: null }));
      await expect(load(userId)).rejects.toThrow();
    }
  });

  it('keeps workspace selection closed when the role projection fails', async () => {
    const error = Error('Local role projection unavailable');
    const load = createEffectiveRoleSource(async () => ({ data: null, error }));
    await expect(load(userId)).rejects.toBe(error);
  });
});
