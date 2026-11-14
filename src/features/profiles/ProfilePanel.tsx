import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { profileInput, professionalCategories, type Application, type ApplicationInput, type ProfileInput, type ProfileSource } from './model';
import { roleLabels } from '../access/roles';
import './profiles.css';
const emptyProfile: ProfileInput = { full_name: '', bio: '', city: '', public_opt_in: false, category: '', specialization: '', clinic_name: '', experience_years: null, fee_paise: null, languages: [], video_available: false, in_clinic_available: false };
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'This request could not be completed. Please retry.';
export function ProfilePanel({ source, contextKey, fullName = '' }: { source: ProfileSource; contextKey: string; fullName?: string }) {
  const own = useQuery({ queryKey: ['own-profile', contextKey], queryFn: ({ signal }) => source.profile(signal), retry: false, gcTime: 0 });
  const applications = useQuery({ queryKey: ['own-applications', contextKey], queryFn: ({ signal }) => source.applications(signal), retry: false, gcTime: 0 });
  const [draft, setDraft] = useState<ProfileInput>({ ...emptyProfile, full_name: fullName });
  const [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [fee, setFee] = useState(''), [languages, setLanguages] = useState('');
  useEffect(() => {
    if (!dirty && own.data) { const { id: _id, revision: _revision, ...input } = own.data; setDraft(input); setFee(input.fee_paise === null ? '' : (input.fee_paise / 100).toFixed(2)); setLanguages(input.languages.join(', ')); }
  }, [own.data, dirty]);
  const field = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => { setDraft(current => ({ ...current, [key]: value })); setDirty(true); setNotice(''); };
  async function save(event: FormEvent) {
    event.preventDefault(); if (busy) return; setError(''); setNotice('');
    if (fee && !/^(0|[1-9][0-9]{0,6})(\.[0-9]{1,2})?$/.test(fee)) { setError('Enter a fee with up to two decimal places.'); return; }
    const [rupees, paise = ''] = fee.split('.');
    const input = profileInput.safeParse({ ...draft, languages: languages.split(',').map(value => value.trim()).filter(Boolean), fee_paise: fee ? Number(BigInt(rupees) * 100n + BigInt(paise.padEnd(2, '0'))) : null });
    if (!input.success) { setError('Check the profile fields and their limits before saving.'); return; }
    setBusy(true);
    try { await source.save(input.data, own.data?.revision ?? 0); setDirty(false); await own.refetch(); setNotice('Your profile was saved. Public discovery still requires approved professional access and your opt-in.'); }
    catch (failure) { setError(errorMessage(failure)); } finally { setBusy(false); }
  }
  return <section className="profile-panel" aria-label="Your profile and professional access">
    <h2>Your profile</h2><p>Choose what to share. Registration documents and review information stay private.</p>
    {own.isPending ? <p role="status">Loading your profile…</p> : own.isError ? <div role="alert"><p>Profile access could not be checked. No sample profile has been substituted.</p><button onClick={() => { void own.refetch(); }}>Retry profile</button></div> : <form onSubmit={save}>
      <fieldset disabled={busy}><legend>Profile details</legend>
        <label>Display name<input value={draft.full_name} minLength={2} maxLength={100} required onChange={event => field('full_name', event.target.value)} /></label>
        <label>Biography<textarea value={draft.bio} maxLength={2000} onChange={event => field('bio', event.target.value)} /></label>
        <label>City<input value={draft.city} maxLength={100} onChange={event => field('city', event.target.value)} /></label>
        <label>Medical system<select value={draft.category} onChange={event => field('category', event.target.value as ProfileInput['category'])}>{['', 'Ayurveda', 'Siddha', 'Unani', 'Homeopathy', 'Yoga & Naturopathy'].map(value => <option key={value} value={value}>{value || 'Not applicable'}</option>)}</select></label>
        <label>Specialization<input value={draft.specialization} maxLength={120} onChange={event => field('specialization', event.target.value)} /></label>
        <label>Clinic name<input value={draft.clinic_name} maxLength={150} onChange={event => field('clinic_name', event.target.value)} /></label>
        <label>Years of experience<input type="number" min={0} max={80} step={1} value={draft.experience_years ?? ''} onChange={event => field('experience_years', event.target.value === '' ? null : Number(event.target.value))} /></label>
        <label>Consultation fee (INR)<input inputMode="decimal" value={fee} onChange={event => { setFee(event.target.value); setDirty(true); }} /></label>
        <label>Languages, separated by commas<input value={languages} onChange={event => { setLanguages(event.target.value); setDirty(true); }} /></label>
        <label className="profile-check"><input type="checkbox" checked={draft.video_available} onChange={event => field('video_available', event.target.checked)} />Video consultations offered</label>
        <label className="profile-check"><input type="checkbox" checked={draft.in_clinic_available} onChange={event => field('in_clinic_available', event.target.checked)} />In-clinic consultations offered</label>
        <label className="profile-check"><input type="checkbox" checked={draft.public_opt_in} onChange={event => field('public_opt_in', event.target.checked)} />Show my approved professional profile in the public directory</label>
        <button type="submit">{busy ? 'Saving…' : 'Save profile'}</button>
      </fieldset>
    </form>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <h2>Professional access</h2><p>Choosing an account type does not grant a professional role. Submit supporting information for the appropriate reviewer.</p>
    {applications.isPending ? <p role="status">Loading applications…</p> : applications.isError ? <div role="alert"><p>Applications could not be loaded.</p><button onClick={() => { void applications.refetch(); }}>Retry applications</button></div> : <>
      <ul>{applications.data.map(item => <li key={item.id}><strong>{roleLabels[item.category]}</strong> · {item.status.replace(/_/g, ' ')}{item.decision && <p>{item.decision.reason}</p>}</li>)}</ul>
      <ProfessionalApplication source={source} applications={applications.data} fullName={draft.full_name} onSaved={async () => { await applications.refetch(); }} />
    </>}
  </section>;
}
function ProfessionalApplication({ source, applications, fullName, onSaved }: { source: ProfileSource; applications: Application[]; fullName: string; onSaved(): Promise<void> }) {
  const [category, setCategory] = useState<(typeof professionalCategories)[number]>('doctor');
  const [reference, setReference] = useState(''), [issuer, setIssuer] = useState(''), [qualification, setQualification] = useState('');
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [intent, setIntent] = useState<ApplicationInput | null>(null);
  const current = applications.find(item => item.category === category);
  const locked = current && !['rejected', 'suspended'].includes(current.status);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy || locked) return; setError(''); setNotice(''); setBusy(true);
    try {
      if (fullName.trim().length < 2) throw Error('Enter your profile name before applying.');
      if (!file) throw Error('Choose a registration or supporting document.');
      // Retain the same document/key while the unchanged request is retried.
      const pending = intent ?? { category, full_name: fullName, credential_reference: reference, issuer, qualification, document_id: await source.upload(file), request_key: crypto.randomUUID(), revision: current?.revision ?? 0 }; setIntent(pending);
      await source.submit(pending);
      await onSaved(); setIntent(null); setNotice('Application submitted for review. Professional access has not been granted automatically.');
    } catch (failure) { setError(errorMessage(failure)); } finally { setBusy(false); }
  }
  const changed = () => { setIntent(null); setNotice(''); };
  return <form onSubmit={submit}><fieldset disabled={busy}><legend>Apply for professional access</legend>
    <label>Requested account type<select value={category} onChange={event => { setCategory(event.target.value as typeof category); changed(); }}>{professionalCategories.map(value => <option key={value} value={value}>{roleLabels[value]}</option>)}</select></label>
    {locked ? <p role="status">Your application is {current.status.replace(/_/g, ' ')}. A second submission is unavailable while it is active.</p> : <>
      <label>Registration or enrolment reference<input value={reference} minLength={2} maxLength={100} required onChange={event => { setReference(event.target.value); changed(); }} /></label>
      <label>Issuing authority or institution<input value={issuer} minLength={2} maxLength={150} required onChange={event => { setIssuer(event.target.value); changed(); }} /></label>
      <label>Qualification or business authorization<input value={qualification} minLength={2} maxLength={200} required onChange={event => { setQualification(event.target.value); changed(); }} /></label>
      <label>Supporting document (PDF, JPEG or PNG; up to 5 MB)<input type="file" accept="application/pdf,image/jpeg,image/png" required onChange={event => { setFile(event.target.files?.[0] ?? null); changed(); }} /></label>
      <button type="submit">{busy ? 'Submitting…' : 'Submit application'}</button>
    </>}
  </fieldset>{error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}</form>;
}
