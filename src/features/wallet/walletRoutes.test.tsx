import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AccountSnapshot } from '@/features/accounts/sessionStore';
import { accountRoles, roleLabels } from '@/features/access/roles';
import { sessionFor } from '@/test/accountFixtures';
import { previewForPath } from '@/lib/previewPolicy';
import WalletRoute from './WalletRoute';

const mock = vi.hoisted(() => ({ state: {} as AccountSnapshot, status: vi.fn(), clear: vi.fn() }));
vi.mock('@/features/accounts/accountService', () => ({ useAccountSession: () => mock.state, clearPrivateQueries: mock.clear, accountStore: { refresh: vi.fn() } }));
vi.mock('./payoutSource',()=>({mayRequestPayout:()=>false,payoutSource:()=>({beneficiaries:async()=>({items:[],hasMore:false}),history:async()=>({items:[],hasMore:false})})}));
vi.mock('./service', () => ({ walletSource: () => ({ status: mock.status }) }));
const state = (roles = ['patient']): AccountSnapshot => ({ session: sessionFor('wallet-owner'), account: { roles, fullName: 'Synthetic owner', requestedRole: 'patient', completedAt: '2026-11-05' }, loading: false, error: null, revision: 1 });
const unavailable = { unit: 'INR_PAISE', initialized: false, balance: null, entries: [], hasMore: false };
function tree(path = '/wallet') { return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}><MemoryRouter initialEntries={[path]}><WalletRoute /></MemoryRouter></QueryClientProvider>; }
beforeEach(() => { vi.clearAllMocks(); mock.state = state(); mock.status.mockResolvedValue(unavailable); });
afterEach(cleanup);
describe('wallet ownership and workspace routes', () => {
  it.each(accountRoles)('allows %s to request only their own recorded balance', async role => {
    mock.state = state([role]); render(tree()); expect(await screen.findByText('Balance not available yet')).toBeInTheDocument();
    expect(mock.status).toHaveBeenCalledTimes(1); expect(screen.queryByText(/all wallets|all users/i)).not.toBeInTheDocument();
  });
  it('requires an explicit assigned workspace for a multi-role account', async () => {
    mock.state = state(['patient', 'doctor']); render(tree());
    expect(screen.getByRole('heading')).toHaveTextContent('Choose your wallet workspace'); expect(mock.status).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: roleLabels.admin })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Doctor' }));
    expect(await screen.findByText('Balance not available yet')).toBeInTheDocument();
  });
  it.each(['doctor', 'super_admin', 'unknown', ''])('denies ungranted workspace %s before the source is called', role => {
    render(tree('/wallet?workspace=' + role)); expect(screen.getByRole('heading')).toHaveTextContent('not available'); expect(mock.status).not.toHaveBeenCalled();
  });
  it.each(['loading', 'error', 'signed-out', 'unconfirmed', 'expired', 'incomplete', 'revoked'] as const)('loads no wallet while identity is %s', kind => {
    if (kind === 'loading') mock.state.loading = true;
    if (kind === 'error') mock.state.error = 'Private account error';
    if (kind === 'signed-out') mock.state.session = null;
    if (kind === 'unconfirmed') mock.state.session!.user.email_confirmed_at = undefined;
    if (kind === 'expired') mock.state.session!.expires_at = 1;
    if (kind === 'incomplete') mock.state.account!.completedAt = null;
    if (kind === 'revoked') mock.state.account!.roles = [];
    render(tree()); expect(mock.status).not.toHaveBeenCalled(); expect(screen.queryByText('Recorded money balance')).not.toBeInTheDocument();
  });
  it('removes old account data and aborts in-flight reads when access is revoked', async () => {
    mock.status.mockImplementation(() => new Promise(() => {})); const view = render(tree());
    await waitFor(() => expect(mock.status).toHaveBeenCalledTimes(1)); const signal = mock.status.mock.calls[0][2] as AbortSignal;
    mock.state = { ...state([]), revision: 2 }; view.rerender(tree());
    expect(screen.getByRole('heading')).toHaveTextContent('not available'); expect(signal.aborted).toBe(true); expect(mock.clear).toHaveBeenCalled();
  });
  it.each(['/wallet', '/dashboard/wallet', '/doctor/ayuzee-money', '/workspace/patient/account.wallet'])('keeps %s behind functional release containment', path => {
    expect(previewForPath(path)).toBeTruthy();
  });
});
