import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MfaPanel } from './MfaPanel';
import type { MfaSource } from './mfa';
const factorId = '50000000-0000-4000-8000-000000000001';
const source = { status: vi.fn(), enroll: vi.fn(), verify: vi.fn(), remove: vi.fn() } satisfies MfaSource;
function show() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}><MfaPanel source={source} contextKey="synthetic:1"/></QueryClientProvider>); }
beforeEach(() => { vi.resetAllMocks(); source.status.mockResolvedValue({ current: 'aal1', factors: [] }); source.enroll.mockResolvedValue({ id: factorId, secret: 'SYNTHETICSETUPKEY', qr: 'data:image/svg+xml;utf-8,<svg/>' }); source.verify.mockResolvedValue(undefined); source.remove.mockResolvedValue(undefined); });
afterEach(cleanup);
describe('own-account authenticator interface', () => {
  it('never substitutes a successful status when security cannot be loaded', async () => { source.status.mockRejectedValue(Error('private server detail')); show(); expect(await screen.findByRole('alert')).toHaveTextContent('could not be checked'); expect(screen.queryByRole('button', { name: 'Set up authenticator' })).not.toBeInTheDocument(); });
  it('only reveals setup details after deliberate enrollment and clears the secret after verification', async () => {
    show(); await userEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' })); expect(await screen.findByAltText('Authenticator setup QR code')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Six-digit authenticator code'), '123456'); source.status.mockResolvedValue({ current: 'aal2', factors: [{ id: factorId, name: 'Phone authenticator', verified: true }] });
    await userEvent.click(screen.getByRole('button', { name: 'Verify code' })); expect(await screen.findByText('Current session: Second factor verified.')).toBeInTheDocument(); expect(source.verify).toHaveBeenCalledWith(factorId, '123456'); expect(screen.queryByText('SYNTHETICSETUPKEY')).not.toBeInTheDocument();
  });
  it('keeps failed verification recoverable without granting elevated session state', async () => {
    show(); await userEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' })); await screen.findByLabelText('Six-digit authenticator code');
    source.verify.mockRejectedValue(Error('invalid or expired code')); await userEvent.type(screen.getByLabelText('Six-digit authenticator code'), '123456'); await userEvent.click(screen.getByRole('button', { name: 'Verify code' })); expect(await screen.findByRole('alert')).toHaveTextContent('could not be confirmed'); expect(screen.getByLabelText('Six-digit authenticator code')).toHaveValue(''); expect(screen.queryByText('Current session: Second factor verified.')).not.toBeInTheDocument();
  });
  it('requires an explicit verified factor choice for step-up', async () => {
    source.status.mockResolvedValue({ current: 'aal1', factors: [{ id: factorId, name: 'Work phone', verified: true }] }); show(); const button = await screen.findByRole('button', { name: 'Verify code' }); expect(button).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText('Authenticator'), factorId); await userEvent.type(screen.getByLabelText('Six-digit authenticator code'), '123456'); await userEvent.click(button); expect(source.verify).toHaveBeenCalledWith(factorId, '123456');
  });
  it('requires confirmation before removal and explains the loss of sensitive access', async () => {
    source.status.mockResolvedValue({ current: 'aal2', factors: [{ id: factorId, name: 'Work phone', verified: true }] }); show(); await userEvent.click(await screen.findByRole('button', { name: 'Remove Work phone' })); expect(source.remove).not.toHaveBeenCalled(); expect(screen.getByText(/blocks sensitive actions until/)).toBeInTheDocument();
    source.status.mockResolvedValue({ current: 'aal1', factors: [] }); await userEvent.click(screen.getByRole('button', { name: 'Confirm authenticator removal' })); expect(source.remove).toHaveBeenCalledWith(factorId); expect(await screen.findByText(/Authenticator removed/)).toBeInTheDocument();
  });
  it('cancels an unverified setup without retaining its private QR or key', async () => { show(); await userEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' })); await userEvent.click(await screen.findByRole('button', { name: 'Cancel setup' })); expect(source.remove).toHaveBeenCalledWith(factorId); expect(screen.queryByAltText('Authenticator setup QR code')).not.toBeInTheDocument(); });
});
