import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReceptionSchedule, type ReceptionSource } from './ReceptionSchedule';
import { createReceptionReviewSource, receptionBranches } from '../../../tests/browser/staging/receptionSource';

function show(source: ReceptionSource) {
  return render(<QueryClientProvider client={new QueryClient()}>
    <ReceptionSchedule branches={receptionBranches} source={source} />
  </QueryClientProvider>);
}

describe('HMS reception schedule', () => {
  it('books, checks in and cancels a sample appointment and resets the filters when changing branch', async () => {
    const user = userEvent.setup();
    show(createReceptionReviewSource());
    await user.click((await screen.findAllByRole('button', { name: 'Book slot' }))[0]);
    const book = within(screen.getByRole('dialog', { name: 'Book appointment' }));
    await user.type(book.getByLabelText('Find a patient'), 'CH-0316');
    await user.selectOptions(book.getByLabelText('Patient', { exact: true }), 'ch-03');
    await user.click(book.getByRole('button', { name: 'Book appointment' }));
    expect(await screen.findByText('Appointment booked.')).toBeVisible();
    const newBooking = within((await screen.findByText('Dev Patel')).closest('li')!);
    await user.click(newBooking.getByRole('button', { name: 'Check in' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Check in' }));
    expect(await screen.findByText('Patient checked in.')).toBeVisible();
    await user.click(within((await screen.findByText('Meera Anand')).closest('li')!).getByRole('button', { name: 'Cancel' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel appointment' }));
    expect(await screen.findByText('Appointment cancelled.')).toBeVisible();
    await user.selectOptions(screen.getByLabelText('Appointment status'), 'checked_in');
    await user.selectOptions(screen.getByLabelText('Branch'), 'coimbatore');
    expect(await screen.findAllByText('Dr. Sana Iyer')).toHaveLength(2);
    expect(screen.queryByText('Dev Patel')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Appointment status')).toHaveValue('all');
  });

  it('shows an unconfirmed mutation and retries with the same booking request', async () => {
    const user = userEvent.setup();
    const source = createReceptionReviewSource();
    const originalChange = source.change;
    source.change = vi.fn(originalChange).mockRejectedValueOnce(new Error('Connection lost'));
    show(source);
    await user.click((await screen.findAllByRole('button', { name: 'Book slot' }))[0]);
    const dialog = within(screen.getByRole('dialog', { name: 'Book appointment' }));
    const patient = dialog.getByLabelText('Patient', { exact: true });
    await user.selectOptions(patient, 'ch-03');
    await user.click(dialog.getByRole('button', { name: 'Book appointment' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('could not be confirmed');
    expect(patient).toBeDisabled();
    expect(screen.queryByText('Appointment booked.')).not.toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Book appointment' }));
    expect(await screen.findByText('Appointment booked.')).toBeVisible();
    expect(source.change).toHaveBeenCalledTimes(2);
    expect(vi.mocked(source.change).mock.calls[1]).toEqual(vi.mocked(source.change).mock.calls[0]);
  });
});
