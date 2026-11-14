import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { HmsRoleGuard } from '@/components/hms/HmsRoleGuard';
const mock = vi.hoisted(() => ({ membership: { selected: undefined as undefined | { role: string }, loading: false, error: null as string | null } }));
vi.mock('./useHospitalMembership', () => ({ useHospitalMembership: () => mock.membership }));
afterEach(cleanup);
describe('legacy hospital guard uses scoped membership', () => {
  it('denies a global title without an explicit current hospital assignment', () => { mock.membership = { selected: undefined, loading: false, error: null }; render(<HmsRoleGuard allowedRoles={['admin']}><p>Private records</p></HmsRoleGuard>); expect(screen.queryByText('Private records')).not.toBeInTheDocument(); });
  it('does not turn a branch administrator into a doctor or pharmacist', () => { mock.membership = { selected: { role: 'branch_admin' }, loading: false, error: null }; render(<HmsRoleGuard allowedRoles={['doctor', 'pharmacist']}><p>Private records</p></HmsRoleGuard>); expect(screen.queryByText('Private records')).not.toBeInTheDocument(); });
  it('allows an explicit role and hides its content immediately on lookup failure', () => { mock.membership = { selected: { role: 'branch_doctor' }, loading: false, error: null }; const view = render(<HmsRoleGuard allowedRoles={['doctor']}><p>Private records</p></HmsRoleGuard>); expect(screen.getByText('Private records')).toBeInTheDocument(); mock.membership.error = 'revoked'; view.rerender(<HmsRoleGuard allowedRoles={['doctor']}><p>Private records</p></HmsRoleGuard>); expect(screen.queryByText('Private records')).not.toBeInTheDocument(); });
});
