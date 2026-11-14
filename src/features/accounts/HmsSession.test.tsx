import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { AccountSnapshot } from './sessionStore';
import { useHmsAccess, canAccessBranch } from '@/hooks/useHmsAccess';
import { useHospitalMembership } from '../access/useHospitalMembership';
import { sessionFor, deferred } from '@/test/accountFixtures';
import type { ScopedMembership } from '../access/authority';
const mock = vi.hoisted(() => ({ state: {} as AccountSnapshot, read: vi.fn() }));
vi.mock('./accountService', () => ({ useAccountSession: () => mock.state }));
vi.mock('../access/authorityService', () => ({ authoritySource: { memberships: (...args: unknown[]) => mock.read(...args) } }));
const membership = (): ScopedMembership => ({ id: '40000000-0000-4000-8000-000000000001', organization_id: '40000000-0000-4000-8000-000000000002', branch_id: '40000000-0000-4000-8000-000000000003', role: 'branch_doctor', modules: ['schedule'], expires_at: '2099-01-01T00:00:00Z' });
let revision = 1;
beforeEach(() => { vi.resetAllMocks(); mock.state = { session: sessionFor('a'), account: { roles: ['doctor'], fullName: 'Synthetic', requestedRole: 'doctor', completedAt: null }, loading: false, error: null, revision: ++revision }; mock.read.mockResolvedValue([membership()]); });
afterEach(cleanup);
function hook() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderHook(() => ({ access: useHmsAccess(), scope: useHospitalMembership() }), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}
it('uses current server memberships and grants only explicit modules', async () => { const view = hook(); await waitFor(() => expect(view.result.current.access.hasAccess).toBe(true)); expect(view.result.current.access.modules).toEqual(['opd']); });
it('requires explicit choice when multiple branches are assigned and never merges them', async () => {
  const first = membership(), second = { ...first, id: '40000000-0000-4000-8000-000000000004', branch_id: '40000000-0000-4000-8000-000000000005' };
  mock.read.mockResolvedValue([first, second]); const view = hook(); await waitFor(() => expect(view.result.current.scope.memberships).toHaveLength(2)); expect(view.result.current.access.hasAccess).toBe(false);
  act(() => view.result.current.scope.select(second.id)); await waitFor(() => expect(view.result.current.access.branch).toBe(second.branch_id)); expect(view.result.current.access.branches).toEqual([second.branch_id]);
});
it('does not expand an empty permission list or let an owner bypass branch scope', async () => {
  mock.read.mockResolvedValue([{ ...membership(), role: 'owner', modules: [] }]); const view = hook(); await waitFor(() => expect(view.result.current.access.loading).toBe(false));
  expect(view.result.current.access.modules).toEqual([]); expect(canAccessBranch(view.result.current.access, 'foreign')).toBe(false);
});
it('rejects expired and invalid expiry, unavailable membership and general admin shortcuts', async () => {
  for (const expires_at of ['invalid', '2000-01-01']) { mock.read.mockResolvedValueOnce([{ ...membership(), expires_at }]); const view = hook(); await waitFor(() => expect(view.result.current.access.loading).toBe(false)); expect(view.result.current.access.hasAccess).toBe(false); view.unmount(); }
  mock.state.account!.roles = ['admin']; mock.read.mockResolvedValueOnce([]); const view = hook(); await waitFor(() => expect(view.result.current.access.loading).toBe(false)); expect(view.result.current.access.hasAccess).toBe(false);
});
it('does not expose the previous branch while the next account lookup is pending or fails', async () => {
  const view = hook(); await waitFor(() => expect(view.result.current.access.hasAccess).toBe(true));
  const next = deferred<ScopedMembership[]>(); mock.read.mockReturnValueOnce(next.promise); mock.state = { ...mock.state, session: sessionFor('b'), revision: ++revision }; view.rerender();
  expect(view.result.current.access.hasAccess).toBe(false); expect(view.result.current.access.modules).toEqual([]);
  await act(async () => next.reject(Error('unavailable'))); expect(view.result.current.access.hasAccess).toBe(false);
});
