import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProfilePanel } from './ProfilePanel';
import { ProfessionalReview } from './ProfessionalReview';
import { createProfileSource, ProfileError } from './gateway';
import type { Application, ProfileSource } from './model';
const pending: Application = { id: '40000000-0000-4000-8000-000000000001', category: 'doctor', full_name: 'Synthetic applicant', credential_reference: 'REG-EXAMPLE', issuer: 'Synthetic council', qualification: 'Synthetic degree', document_id: '40000000-0000-4000-8000-000000000002', revision: 1, status: 'submitted', updated_at: '2026-11-05T01:00:00Z', decision: null };
const saved = { id: '40000000-0000-4000-8000-000000000003', full_name: 'Synthetic applicant', bio: '', city: '', public_opt_in: false, category: '' as const, specialization: '', clinic_name: '', experience_years: 0, fee_paise: 0, languages: [], video_available: false, in_clinic_available: false, revision: 1 };
const source = { profile: vi.fn(), save: vi.fn(), applications: vi.fn(), submit: vi.fn(), queue: vi.fn(), decide: vi.fn(), upload: vi.fn(), document: vi.fn() } satisfies ProfileSource;
function show(review = false) { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>{review ? <ProfessionalReview source={source} contextKey="reviewer:1" /> : <ProfilePanel source={source} contextKey="owner:1" fullName="Synthetic applicant" />}</QueryClientProvider>); }
beforeEach(() => { vi.clearAllMocks(); source.profile.mockResolvedValue(null); source.applications.mockResolvedValue([]); source.queue.mockResolvedValue([pending]); source.upload.mockResolvedValue(pending.document_id); source.submit.mockResolvedValue(pending); source.save.mockResolvedValue(saved); });
afterEach(cleanup);
describe('profile and professional approval interface', () => {
  it('starts with private opt-in and preserves zero values when saving', async () => {
    source.profile.mockResolvedValue(saved); show(); await screen.findByRole('button', { name: 'Save profile' });
    expect(screen.getByLabelText('Years of experience')).toHaveValue(0);
    expect(screen.getByLabelText('Consultation fee (INR)')).toHaveValue('0.00');
    expect(screen.getByRole('checkbox', { name: /public directory/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was saved');
    expect(source.save).toHaveBeenCalledWith(expect.objectContaining({ fee_paise: 0, experience_years: 0, public_opt_in: false }), 1);
  });
  it('keeps failed edits rather than claiming the profile was saved', async () => {
    source.save.mockRejectedValue(new ProfileError('P5601')); show(); await screen.findByRole('button', { name: 'Save profile' });
    await userEvent.type(screen.getByLabelText('City'), 'Chennai');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('changed'); expect(screen.getByLabelText('City')).toHaveValue('Chennai');
    expect(screen.queryByText(/Your profile was saved/)).not.toBeInTheDocument();
  });
  it('retains a document and submission reference on an unchanged failed retry', async () => {
    source.submit.mockRejectedValueOnce(new ProfileError('network')); show(); await screen.findByRole('button', { name: 'Submit application' });
    await userEvent.type(screen.getByLabelText('Registration or enrolment reference'), 'SYNTHETIC-REG');
    await userEvent.type(screen.getByLabelText('Issuing authority or institution'), 'Synthetic council');
    await userEvent.type(screen.getByLabelText('Qualification or business authorization'), 'Synthetic degree');
    await userEvent.upload(screen.getByLabelText(/Supporting document/), new File(['%PDF-1.4'], 'synthetic.pdf', { type: 'application/pdf' }));
    // jsdom 20 does not connect user-event's FileList to native required-file validity.
    // Submit the populated form to exercise its async retry controller; browser checks remain separate.
    expect((screen.getByLabelText(/Supporting document/) as HTMLInputElement).files).toHaveLength(1);
    fireEvent.submit(screen.getByRole('button', { name: 'Submit application' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be completed');
    fireEvent.submit(screen.getByRole('button', { name: 'Submit application' }).closest('form')!);
    expect(await screen.findByRole('status')).toHaveTextContent('Application submitted for review');
    expect(source.upload).toHaveBeenCalledTimes(1); expect(source.submit.mock.calls[1][0]).toEqual(source.submit.mock.calls[0][0]);
  });
  it('blocks duplicate active applications and never displays automatic approval', async () => {
    source.applications.mockResolvedValue([pending]); show();
    expect(await screen.findByText(/A second submission is unavailable/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit application' })).not.toBeInTheDocument(); expect(source.submit).not.toHaveBeenCalled();
  });
  it('requires checked authority and an evidence reason before approving', async () => {
    show(true); await screen.findByText(pending.full_name);
    await userEvent.selectOptions(screen.getByLabelText('Decision'), 'approve');
    await userEvent.type(screen.getByLabelText('Review reason and evidence'), 'Synthetic issuing authority checked');
    await userEvent.click(screen.getByRole('button', { name: 'Record decision' })); expect(source.decide).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /checked the appropriate issuing authority/ }));
    source.decide.mockResolvedValue({ ...pending, status: 'approval_pending', revision: 2 });
    source.queue.mockResolvedValue([{ ...pending, status: 'approval_pending', revision: 2 }]);
    await userEvent.click(screen.getByRole('button', { name: 'Record decision' }));
    expect(await screen.findByText('Status: approval pending')).toBeInTheDocument();
    expect(source.decide).toHaveBeenCalledWith(expect.objectContaining({ id: pending.id, revision: 1, registry_checked: true, outcome: 'approve' }));
  });
  it('shows expired reviewer authority as an error without disclosing applications', async () => {
    source.queue.mockRejectedValue(new ProfileError('42501')); show(true);
    expect(await screen.findByRole('alert')).toHaveTextContent('delegation may be missing or expired'); expect(screen.queryByText(pending.full_name)).not.toBeInTheDocument();
  });
  it('refuses malformed projections, arbitrary fields and fake uploads', async () => {
    const transport = vi.fn().mockResolvedValue({ data: { profile: { ...saved, user_id: 'private' } }, error: null });
    const api = createProfileSource(transport, 'patient'); await expect(api.profile()).rejects.toThrow();
    await expect(api.upload(new File(['fake'], 'test.pdf', { type: 'application/pdf' }))).rejects.toMatchObject({ code: 'FEATURE_PREVIEW' });
    const unavailable = createProfileSource(transport, 'untrusted'); await expect(unavailable.profile()).rejects.toMatchObject({ code: '42501' });
  });
});
