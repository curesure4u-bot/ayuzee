import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WalletPanel } from './WalletPanel';
import { WalletError, createWalletSource } from './gateway';
import { walletSource } from './service';
import { formatWalletAmount } from './format';
import type { WalletStatus } from './model';

const entry = { id: '30000000-0000-4000-8000-000000000001', amount: '12345', purpose: 'fixture_credit' as const, created_at: '2026-11-05T01:00:00Z' };
const money: WalletStatus = { unit: 'INR_PAISE', initialized: true, balance: '12345', entries: [entry], hasMore: false };
const uninitialized: WalletStatus = { ...money, initialized: false, balance: null, entries: [] };
const status = vi.fn();
function show(contextKey = 'account-a:patient:1') {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}><MemoryRouter><WalletPanel source={{ status }} contextKey={contextKey} /></MemoryRouter></QueryClientProvider>);
}
beforeEach(() => { vi.clearAllMocks(); status.mockResolvedValue(money); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('recorded wallet interface', () => {
  it.each([
    ['9000000000000000', 'INR_PAISE', '₹9,00,00,00,00,00,000.00'],
    ['-1', 'INR_PAISE', '−₹0.01'], ['0', 'INR_PAISE', '₹0.00'],
    ['9000000000000000', 'COIN', '9,00,00,00,00,00,00,000 coins'],
  ] as const)('formats %s %s without floating point loss', (value, unit, expected) => {
    expect(formatWalletAmount(value, unit)).toBe(expected);
  });
  it('shows loading without a fake zero then a bounded read-only history', async () => {
    show(); expect(screen.getByRole('status')).toHaveTextContent('Checking');
    expect(screen.queryByText('₹0.00')).not.toBeInTheDocument();
    expect(await screen.findByText('Recorded money balance')).toBeInTheDocument();
    expect(screen.getAllByText('₹123.45')).toHaveLength(2);
    expect(screen.getByText('Test credit')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /top.?up|withdraw|redeem|pay/i })).not.toBeInTheDocument();
    expect(status).toHaveBeenCalledWith('INR_PAISE', 1, expect.any(AbortSignal));
  });
  it('distinguishes uninitialized, verified zero and empty later pages', async () => {
    status.mockResolvedValueOnce(uninitialized); const view = show();
    expect(await screen.findByText('Balance not available yet')).toBeInTheDocument();
    expect(screen.queryByText('₹0.00')).not.toBeInTheDocument();
    status.mockResolvedValueOnce({ ...money, balance: '0', entries: [] });
    await userEvent.click(screen.getByRole('button', { name: 'Refresh balance' }));
    expect(await screen.findByText('₹0.00')).toBeInTheDocument();
    expect(screen.getByText('No recorded activity yet.')).toBeInTheDocument(); view.unmount();
  });
  it('does not retain a previous amount after a failed refresh and can retry', async () => {
    show(); await screen.findByText('Recorded money balance');
    status.mockRejectedValueOnce(new WalletError('network'));
    await userEvent.click(screen.getByRole('button', { name: 'Refresh balance' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be checked');
    expect(screen.queryByText('₹123.45')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Recorded money balance')).toBeInTheDocument();
  });
  it('keeps coins separate and returns pagination to page one on a unit change', async () => {
    status.mockResolvedValueOnce({ ...money, hasMore: true }); show(); await screen.findByText('Recorded money balance');
    status.mockResolvedValueOnce({ ...money, entries: [] });
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('There is no activity on this page. Return to the previous page or refresh.')).toBeInTheDocument();
    status.mockResolvedValueOnce({ ...money, unit: 'COIN', balance: '50', entries: [] });
    await userEvent.selectOptions(screen.getByLabelText('Balance type'), 'COIN');
    expect(await screen.findByText('50 coins')).toBeInTheDocument();
    expect(screen.queryByText('₹123.45')).not.toBeInTheDocument();
    expect(screen.getByText('Page 1')).toBeInTheDocument();
    expect(status).toHaveBeenLastCalledWith('COIN', 1, expect.any(AbortSignal));
  });
  it('aborts a stale unit request and does not display its late result', async () => {
    let finish!: (value: WalletStatus) => void;
    status.mockImplementationOnce(() => new Promise<WalletStatus>(resolve => { finish = resolve; })); show();
    await waitFor(() => expect(status).toHaveBeenCalledTimes(1));
    const signal = status.mock.calls[0][2] as AbortSignal;
    status.mockResolvedValueOnce({ ...money, unit: 'COIN', balance: '75', entries: [] });
    await userEvent.selectOptions(screen.getByLabelText('Balance type'), 'COIN');
    expect(await screen.findByText('75 coins')).toBeInTheDocument(); expect(signal.aborted).toBe(true);
    finish(money); await waitFor(() => expect(screen.queryByText('₹123.45')).not.toBeInTheDocument());
  });
  it('masks transport details and validates workspace before any request', async () => {
    const transport = vi.fn();
    await expect(createWalletSource(transport, 'untrusted').status('COIN', 1)).rejects.toMatchObject({ kind: 'access' });
    expect(transport).not.toHaveBeenCalled();
    await expect(createWalletSource(async () => ({ data: null, error: { code: '42501', message: 'PRIVATE_SQL_DETAIL' } }), 'patient').status('COIN', 1)).rejects.not.toThrow('PRIVATE_SQL_DETAIL');
  });
  it('keeps the application candidate adapter unavailable without network or credentials', async () => {
    const fetch = vi.fn(() => { throw Error('Network access must stay disabled'); }); vi.stubGlobal('fetch', fetch);
    await expect(walletSource('patient').status('INR_PAISE', 1)).rejects.toMatchObject({ kind: 'unavailable' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
