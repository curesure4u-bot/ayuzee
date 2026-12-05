import type { FormEvent } from 'react';
import { ArrowRight, CalendarPlus, ChevronRight, ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { programmeAction, readProgrammes, readReports } from './data';
import { clinicalPath, displayStatus, visitDate } from './display';
import { ProgrammeProgress } from './ProgrammeProgress';
import { useClinicalAction, useClinicalQuery } from './queries';
import type { Programme, ProgrammeRole } from './types';
import './practitioner.css';

function programPath(role: ProgrammeRole, id: string) {
  return `/workspace/${role}/programmes/${id}`;
}

export function ProgrammeView({ role, id, referrals = false, readOnly = false }: {
  role: ProgrammeRole; id?: string; referrals?: boolean; readOnly?: boolean;
}) {
  const state = useClinicalQuery(`${role}/programmes/${id ?? ''}/${referrals}`, async signal => {
    if (!referrals) return readProgrammes(role, signal, id);
    if (role !== 'doctor') return readProgrammes(role, signal, id, 'referred');
    const [awaitingSelection, referred] = await Promise.all([
      readProgrammes(role, signal, id, 'awaiting_selection'),
      readProgrammes(role, signal, id, 'referred'),
    ]);
    return [...awaitingSelection, ...referred];
  });
  if (state.error) return <QueryError retry={state.refresh} />;
  if (state.loading) return <p className="patient-loading" role="status">Loading treatment programmes…</p>;
  const programmes = state.data ?? [];
  if (!programmes.length) return <section className="patient-panel clinician-empty">
    <ClipboardList size={25} aria-hidden="true" />
    <h2>{id ? 'This programme is unavailable' : referrals ? 'No referrals to review' : 'No treatment programmes yet'}</h2>
    {!id && <p>Programmes will appear here when they are connected to your account.</p>}
  </section>;
  if (id) return <ProgrammeDetails key={id} programme={programmes[0]} role={role} refresh={state.refresh} readOnly={readOnly} />;
  return <div className="clinician-stack">{programmes.map(programme => <Link key={programme.id}
    className="patient-panel clinician-programme-link" to={programPath(role, programme.id)}>
    <div><h2>{programme.title}</h2><p>{role === 'patient' ? programme.referrer : programme.patient} · {displayStatus(programme.status)}</p></div>
    <ProgrammeProgress programme={programme} compact />
    <ChevronRight size={18} aria-hidden="true" />
  </Link>)}</div>;
}

function ProgrammeDetails({ programme, role, refresh, readOnly }: {
  programme: Programme; role: ProgrammeRole; refresh: () => void; readOnly: boolean;
}) {
  const action = useClinicalAction();
  const remaining = programme.total - programme.sessions.length;
  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const local = String(form.get('startsAt') ?? '');
    const startsAt = `${local}:00+05:30`;
    void action.run(async () => {
      await programmeAction('therapist', 'schedule', programme.id, { startsAt, duration: Number(form.get('duration')) });
      refresh();
    });
  }
  return <div className="clinician-stack" aria-busy={action.busy}>
    <section className="patient-panel">
      <div className="patient-row-heading"><h2>{programme.title}</h2><span>{displayStatus(programme.status)}</span></div>
      {role !== 'patient' && <p>{programme.patient}</p>}
      <dl className="clinician-details"><div><dt>Referring clinician</dt><dd>{programme.referrer || 'Unavailable'}</dd></div>
        <div><dt>Assigned therapist</dt><dd>{programme.therapist || 'Awaiting selection'}</dd></div></dl>
      <ProgrammeProgress programme={programme} />
    </section>
    {programme.instructions && <section className="patient-panel" id="treatment-instructions">
      <h2>Treatment instructions</h2><p className="clinical-text">{programme.instructions}</p>
    </section>}
    {!readOnly && role === 'patient' && programme.status === 'awaiting_selection' && programme.recommendation && <section className="patient-panel">
      <h2>Therapist recommendation</h2><p>{programme.recommendation.name}</p>
      <button className="patient-primary" type="button" disabled={action.busy} onClick={() => void action.run(async () => {
        await programmeAction('patient', 'select', programme.id, { therapist: programme.recommendation?.id }); refresh();
      })}>Choose this therapist <ArrowRight size={16} aria-hidden="true" /></button>
    </section>}
    {!readOnly && role === 'therapist' && programme.status === 'referred' && <section className="patient-panel">
      <h2>Referral for your review</h2><p>The patient selected you for this programme.</p>
      <button className="patient-primary" type="button" disabled={action.busy} onClick={() => void action.run(async () => {
        await programmeAction('therapist', 'accept', programme.id); refresh();
      })}>Accept referral</button>
    </section>}
    {!readOnly && role === 'therapist' && programme.status === 'active' && remaining > 0 && <section className="patient-panel">
      <h2>Schedule a session</h2>
      <form className="clinician-form programme-schedule" onSubmit={schedule}>
        <label>Start time (IST)<input name="startsAt" type="datetime-local" required /></label>
        <label>Duration in minutes<input name="duration" type="number" min={10} max={180} required /></label>
        <button className="patient-primary" type="submit" disabled={action.busy}><CalendarPlus size={17} aria-hidden="true" /> Schedule session</button>
      </form>
    </section>}
    {action.error && <p className="form-error" role="alert">{action.error}</p>}
    <section className="patient-panel"><h2>Sessions</h2>
      {programme.sessions.length === 0 && <p>No sessions scheduled.</p>}
      <ul className="clinician-rows">{programme.sessions.map(session => <li key={session.id}>
        <div><strong>Session {session.number} · {displayStatus(session.status)}</strong>
          <p>{visitDate(session.startsAt)} IST</p>{session.summary && <p className="clinical-text">{session.summary}</p>}</div>
        {role === 'therapist' && <Link className="patient-text-link" to={clinicalPath(role, session.id)}>Open session <ChevronRight size={16} aria-hidden="true" /></Link>}
      </li>)}</ul>
    </section>
    {!readOnly && role === 'doctor' && <ProgrammeReports id={programme.id} />}
  </div>;
}

function ProgrammeReports({ id }: { id: string }) {
  const reports = useClinicalQuery(id, signal => readReports(id, signal));
  return <section className="patient-panel"><h2>Therapist reports</h2>
    {reports.loading && <p role="status">Loading reports…</p>}
    {reports.error && <button className="button button-secondary" onClick={reports.refresh}>Retry reports</button>}
    {reports.data?.length === 0 && <p>No reports yet.</p>}
    <ul className="clinician-rows">{reports.data?.map(report => <li key={report.id}><div>
      <strong>Session {report.number}</strong>
      {report.concern && <p className="clinical-text"><strong>Reported concern</strong> {report.concern}</p>}
      {report.performed && <p className="clinical-text">{report.performed}</p>}
      {report.observations && <p className="clinical-text">{report.observations}</p>}
      {report.response && <p className="clinical-text">{report.response}</p>}
    </div></li>)}</ul>
  </section>;
}

export function QueryError({ retry }: { retry: () => void }) {
  return <section className="patient-panel clinician-empty" role="alert">
    <h2>Couldn’t load this page</h2><p>Check your connection and try again.</p>
    <button type="button" className="button button-secondary" onClick={retry}>Try again</button>
  </section>;
}
