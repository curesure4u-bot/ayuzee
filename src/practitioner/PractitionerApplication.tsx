import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Bell, ClipboardCheck, FileCheck2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../auth/supabase';
import { ThemeControl } from '../ui/ThemeControl';
import { useClinicalQuery } from './queries';
import type { PractitionerRole } from './types';
import './practitioner-application.css';

export interface ApplicationDetails {
  name: string;
  registrationAuthority: string;
  registrationNumber: string;
  registrationExpiresOn: string;
  registrationEvidenceReference: string;
  qualification: string;
  institution: string;
  qualificationEvidenceReference: string;
}

export interface ApplicationAuthorisation {
  reference?: string;
  status: string;
  expiresOn?: string;
  privileges?: string[];
}

interface ApplicantNotification {
  id: string;
  message: string;
  createdAt: string;
}

interface ApplicantStatus {
  id: string;
  kind: PractitionerRole;
  name: string;
  status: string;
  revision: number;
  submittedAt: string;
  details: ApplicationDetails;
  correctionReason?: string;
  decisionReason?: string;
  authorisation?: ApplicationAuthorisation;
  notifications?: ApplicantNotification[];
  workspaceAvailable?: boolean;
}

const statuses: Record<string, { label: string; guidance: string }> = {
  submitted: { label: 'Submitted', guidance: 'Your application is in the review queue.' },
  under_review: { label: 'Under review', guidance: 'A reviewer is checking your credentials.' },
  action_required: { label: 'Changes requested', guidance: 'Address the requested changes before submitting an updated application.' },
  approved: { label: 'Approved', guidance: 'Check your practice authorisation for the current status and privileges.' },
  rejected: { label: 'Rejected', guidance: 'Review the decision below for details.' },
};

function formatDate(date: string, dateOnly = false) {
  const value = new Date(date);
  return Number.isNaN(value.valueOf()) ? 'Date unavailable' : new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeZone: dateOnly ? 'UTC' : 'Asia/Kolkata',
  }).format(value);
}

function display(value: string) {
  const words = value.replace(/[-_]/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

async function requestApplication(role: PractitionerRole, signal?: AbortSignal,
  submission?: { revision: number | null; details: ApplicationDetails }): Promise<ApplicantStatus | null> {
  if (!supabase) throw new Error('The application service is unavailable.');
  const timeout = AbortSignal.timeout(15000);
  const request = submission
    ? supabase.rpc('phase4_applicant_submit', { practitioner_role: role, expected_revision: submission.revision, details: submission.details })
    : supabase.rpc('phase4_applicant_status', { practitioner_role: role });
  const { data, error } = await request.abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout);
  if (error) {
    if (error.code === '40001' || error.code === '23505') throw new Error('Your application has changed. Refresh its status before trying again.');
    if (error.code === '42501') throw new Error('This action is unavailable to your account.');
    if (error.code === '22023' || error.code === '23514') throw new Error('Review your application details and try again.');
    throw new Error('The application request could not be completed. Try again.');
  }
  return data as ApplicantStatus | null;
}

const fields: { name: keyof ApplicationDetails; label: string; limit?: number; date?: boolean; reference?: boolean }[][] = [
  [
    { name: 'registrationAuthority', label: 'Registration authority', limit: 150 },
    { name: 'registrationNumber', label: 'Registration number', limit: 100 },
    { name: 'registrationExpiresOn', label: 'Registration expiry', date: true },
    { name: 'registrationEvidenceReference', label: 'Registration document reference', limit: 180, reference: true },
  ],
  [
    { name: 'qualification', label: 'Qualification', limit: 150 },
    { name: 'institution', label: 'Issuing institution', limit: 150 },
    { name: 'qualificationEvidenceReference', label: 'Qualification document reference', limit: 180, reference: true },
  ],
];

function ApplicationForm({ application, role, onSaved }: {
  application: ApplicantStatus | null; role: PractitionerRole; onSaved: (status: ApplicantStatus) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const instructions = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const values = new FormData(event.currentTarget);
    const read = (name: keyof ApplicationDetails) => String(values.get(name) ?? '').trim();
    const details: ApplicationDetails = {
      name: read('name'), registrationAuthority: read('registrationAuthority'), registrationNumber: read('registrationNumber'),
      registrationExpiresOn: read('registrationExpiresOn'), registrationEvidenceReference: read('registrationEvidenceReference'),
      qualification: read('qualification'), institution: read('institution'), qualificationEvidenceReference: read('qualificationEvidenceReference'),
    };
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const status = await requestApplication(role, undefined, { revision: application?.revision ?? null, details });
      if (!status) throw new Error('The submission could not be confirmed. Refresh your application status.');
      onSaved(status);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The application could not be saved. Try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <section className="application-card" aria-labelledby="practitioner-form-title">
    <h2 id="practitioner-form-title">{application ? 'Update your application' : 'Professional credentials'}</h2>
    <p id={instructions}>Use your credential document references. Keep personal documents and access credentials out of these fields.</p>
    <form className="application-form" onSubmit={submit} aria-busy={busy}>
      <div className="field"><label htmlFor="applicant-name">Full professional name</label>
        <input id="applicant-name" name="name" autoComplete="name" required maxLength={120} defaultValue={application?.details.name} disabled={busy} />
      </div>
      {fields.map((group, index) => <fieldset key={group[0].name} disabled={busy}>
        <legend>{index === 0 ? 'Professional registration' : 'Qualification'}</legend>
        <div className="application-form-grid">{group.map(field => <div className="field" key={field.name}>
          <label htmlFor={`application-${field.name}`}>{field.label}</label>
          <input id={`application-${field.name}`} name={field.name} type={field.date ? 'date' : 'text'}
            required maxLength={field.limit} defaultValue={application?.details[field.name]} aria-describedby={field.reference ? instructions : undefined} />
        </div>)}</div>
      </fieldset>)}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={busy}>
        {busy ? 'Submitting…' : application ? 'Resubmit application' : 'Submit application'}<ArrowRight size={18} aria-hidden="true" />
      </button>
    </form>
  </section>;
}

export function PractitionerApplication({ role, userId, signOut, canSwitch }: {
  role: PractitionerRole; userId: string; signOut: ReactNode; canSwitch: boolean;
}) {
  const query = useClinicalQuery(`${userId}/${role}/application`, signal => requestApplication(role, signal));
  const [saved, setSaved] = useState<{ key: string; application: ApplicantStatus }>();
  const key = `${userId}/${role}`;
  const current = saved?.key === key ? saved.application : query.data;
  const status = current ? statuses[current.status] : undefined;
  const roleLabel = role === 'doctor' ? 'Doctor' : 'Therapist';
  const authorisation = current?.authorisation;
  const title = useRef<HTMLHeadingElement>(null);
  const statusCard = useRef<HTMLElement>(null);
  useEffect(() => {
    document.title = `${roleLabel} application · Ayuzee`;
    title.current?.focus({ preventScroll: true });
  }, [roleLabel]);
  useEffect(() => { if (saved?.key === key) statusCard.current?.focus(); }, [saved, key]);

  function refresh() {
    setSaved(undefined);
    query.refresh();
  }

  return <div className="practitioner-application">
    <header className="application-toolbar site-width"><Link className="brand" to="/">ayuzee<span className="brand-dot">.</span></Link>
      <div><ThemeControl />{signOut}</div>
    </header>
    <main className="application-main site-width" id="main-content">
      <Link className="application-back" to={canSwitch ? '/workspaces' : '/'}><ArrowLeft size={17} aria-hidden="true" />{canSwitch ? 'Your workspaces' : 'Back to Ayuzee'}</Link>
      <div className="application-heading"><span aria-hidden="true"><ClipboardCheck size={25} /></span><h1 ref={title} tabIndex={-1}>{roleLabel} application</h1>
        <p>Submit your credentials and follow your application through review.</p>
      </div>
      {query.loading && !current && <p className="application-card" role="status">Checking your application status…</p>}
      {query.error && !current && <section className="application-card"><p className="form-error" role="alert">Your application status could not be loaded.</p>
        <button className="button button-secondary" type="button" onClick={refresh}>Try again</button></section>}
      {current && <div className="application-layout">
        <section ref={statusCard} tabIndex={-1} className="application-card application-status-card" aria-labelledby="practitioner-status-title">
          <div className="application-section-title"><FileCheck2 size={21} aria-hidden="true" /><h2 id="practitioner-status-title">Application status</h2></div>
          <p className="application-status" data-status={current.status}>{status?.label ?? 'Status unavailable'}</p>
          {status && <p>{status.guidance}</p>}
          <dl className="application-details"><div><dt>Application reference</dt><dd>{current.id}</dd></div>
            <div><dt>Revision</dt><dd>{current.revision}</dd></div><div><dt>Last submitted</dt><dd>{formatDate(current.submittedAt)}</dd></div></dl>
          {current.status === 'action_required' && current.correctionReason && <div className="application-remarks"><h3>Requested changes</h3><p>{current.correctionReason}</p></div>}
          {current.status === 'rejected' && current.decisionReason && <div className="application-remarks"><h3>Decision details</h3><p>{current.decisionReason}</p></div>}
          {authorisation && <div className="application-authorisation">
            <div className="application-section-title"><ShieldCheck size={20} aria-hidden="true" /><h3>Practice authorisation</h3></div>
            <dl className="application-details">{authorisation.reference && <div><dt>Reference</dt><dd>{authorisation.reference}</dd></div>}
              <div><dt>Status</dt><dd>{display(authorisation.status)}</dd></div>
              {authorisation.expiresOn && <div><dt>Expires</dt><dd>{formatDate(authorisation.expiresOn, true)}</dd></div>}
              {!!authorisation.privileges?.length && <div><dt>Privileges</dt><dd>{authorisation.privileges.map(display).join(', ')}</dd></div>}</dl>
          </div>}
          <div className="application-actions"><button type="button" className="button button-secondary" onClick={refresh}>Refresh status</button>
            {current.workspaceAvailable === true && authorisation?.status === 'active' && <Link className="button button-primary" to={`/workspace/${role}`}>Open {role} workspace</Link>}
          </div>
        </section>
        <section className="application-card" aria-labelledby="practitioner-notifications-title">
          <div className="application-section-title"><Bell size={21} aria-hidden="true" /><h2 id="practitioner-notifications-title">Application notifications</h2></div>
          {current.notifications?.length ? <ul className="application-notices" role="list">{current.notifications.map(notice => <li key={notice.id}>
            <p>{notice.message}</p><time dateTime={notice.createdAt}>{formatDate(notice.createdAt)}</time>
          </li>)}</ul> : <p>{current.notifications ? 'You have no application notifications.' : 'Application notifications are currently unavailable.'}</p>}
        </section>
      </div>}
      {(current === null || current?.status === 'action_required') && <ApplicationForm key={`${key}/${current?.revision ?? 'new'}`}
        application={current} role={role} onSaved={application => setSaved({ key, application })} />}
    </main>
  </div>;
}
