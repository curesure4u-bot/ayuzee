import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ClipboardCheck, FileText, Play, ShieldAlert, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { programmeAction, readCandidates, readVisit, writeVisit } from './data';
import { displayStatus, visitDate } from './display';
import { ProgrammeProgress } from './ProgrammeProgress';
import { QueryError } from './Programmes';
import { useClinicalAction, useClinicalQuery } from './queries';
import type { ClinicalAction, PractitionerRole, VisitDetail } from './types';

const doctorFields = [
  ['reason', 'Reason for consultation'], ['symptoms', 'Presenting symptoms'], ['history', 'Relevant history'],
  ['observations', 'Clinical observations and findings'], ['assessment', 'Clinical assessment'],
  ['notes', 'Private clinical notes'], ['summary', 'Patient-visible summary'], ['followUp', 'Follow-up instructions'],
] as const;
const therapistFields = [
  ['performed', 'Therapy performed'], ['observations', 'Session observations'],
  ['response', 'Patient response'], ['summary', 'Patient-visible session summary'],
] as const;

export function ClinicalWorkspace({ role, id, readOnly = false }: { role: PractitionerRole; id: string; readOnly?: boolean }) {
  const state = useClinicalQuery(`${role}/${id}`, signal => readVisit(role, id, signal));
  const doctor = role === 'doctor';
  const title = doctor ? 'Clinical consultation workspace' : 'Therapy session workspace';
  if (state.error) return <><h1 className="patient-page-title">{title}</h1><QueryError retry={state.refresh} /></>;
  if (state.loading) return <><h1 className="patient-page-title">{title}</h1><p role="status">Loading clinical workspace…</p></>;
  if (!state.data) return <section className="patient-panel"><h1 className="patient-page-title">{title}</h1><p>This visit is unavailable to your account.</p></section>;
  return <ClinicalDocument key={`${id}/${state.data.revision}/${state.data.visit.status}`} role={role}
    title={title} detail={state.data} refresh={state.refresh} readOnly={readOnly} />;
}

function ClinicalDocument({ role, title, detail, refresh, readOnly }: {
  role: PractitionerRole; title: string; detail: VisitDetail; refresh: () => void; readOnly: boolean;
}) {
  const [fields, setFields] = useState(detail.fields);
  const [release, setRelease] = useState(false);
  const action = useClinicalAction();
  const doctor = role === 'doctor';
  const { visit, programme } = detail;
  const dirty = Object.keys(fields).some(key => fields[key] !== detail.fields[key]);
  const editable = !readOnly && (visit.status === 'in_progress' || (!doctor && visit.status === 'paused'));
  const startable = !readOnly && detail.verified && (doctor ? visit.status === 'confirmed' : ['scheduled', 'paused'].includes(visit.status));
  const summaryExists = !!fields.summary?.trim();
  const completed = visit.status === 'completed';
  const base = `/workspace/${role}`;
  const duration = Math.round((Date.parse(visit.endsAt) - Date.parse(visit.startsAt)) / 60000);
  const fieldsForRole = doctor ? doctorFields : therapistFields;
  const recordedFields = fieldsForRole.filter(([key]) => fields[key]?.trim());

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const value = button?.value ?? 'save';
    if (value === 'complete' && (summaryExists && !release || !doctor && !fields.performed?.trim()
      || doctor && ![fields.reason, fields.observations, fields.assessment].some(field => field?.trim()))) return;
    perform(value === 'complete' ? 'complete' : 'save');
  }
  function perform(command: ClinicalAction) {
    void action.run(async () => {
      await writeVisit(role, visit.id, command, detail.revision, command === 'start' ? {} : fields);
      refresh();
    });
  }
  function change(field: string, value: string) {
    if (field === 'summary' || field === 'followUp') setRelease(false);
    setFields(current => ({ ...current, [field]: value }));
  }

  return <article aria-busy={action.busy} className="clinical-workspace">
    <div className="clinical-workspace-heading">
      <div>
        <Link className="patient-text-link" to={`${base}/${doctor ? 'appointments' : 'sessions'}`}
          onClick={event => { if (dirty && !window.confirm('Leave this workspace without saving your draft?')) event.preventDefault(); }}>
          <ArrowLeft size={17} aria-hidden="true" /> {doctor ? 'Back to appointments' : 'Back to my sessions'}
        </Link>
        <h1 className="patient-page-title">{title}</h1>
      </div>
      <div className="clinical-heading-actions">
        {startable && <button type="button" className="patient-primary" disabled={action.busy}
          onClick={() => perform('start')}><Play size={16} aria-hidden="true" />
          {visit.status === 'paused' ? 'Resume session' : doctor ? 'Start consultation' : 'Start session'}</button>}
        {editable && <>
          <button type="submit" form="clinical-document" value="save" className="button button-secondary" disabled={action.busy}>Save {doctor ? 'draft' : 'notes'}</button>
          <button type="submit" form="clinical-document" value="complete" className="patient-primary"
            disabled={action.busy || visit.status === 'paused' || (summaryExists && !release)
              || (doctor ? ![fields.reason, fields.observations, fields.assessment].some(field => field?.trim()) : !fields.performed?.trim())}>
            {doctor ? 'Complete consultation' : 'Complete session'}
          </button>
        </>}
      </div>
    </div>
    {action.error && <p className="form-error" role="alert">{action.error}</p>}
    <div className="clinical-columns">
      <aside className="patient-panel clinical-context">
        <div className="clinical-person"><span className="patient-avatar"><UserRound size={20} aria-hidden="true" /></span>
          <div><h2>{visit.patient}</h2><p>{visit.service}</p></div></div>
        {detail.context?.length ? <dl className="clinician-details">{detail.context.map((item, i) =>
          <div key={i}><dt>{item.label}</dt><dd className="clinical-text">{item.value}</dd></div>)}</dl> : doctor && <p>No patient intake on file for this visit.</p>}
        {programme && <>
          <h3>Programme progress</h3><ProgrammeProgress programme={programme} />
          <h3>Treatment instructions</h3>
          <p className="clinical-text">{programme.instructions ?? 'No instructions recorded.'}</p>
          {programme.referrer && <p>Referred by {programme.referrer}</p>}
          <Link className="patient-text-link" to={`${base}/programmes/${programme.id}`}
            onClick={event => { if (dirty && !window.confirm('Leave this workspace without saving your draft?')) event.preventDefault(); }}>View treatment programme</Link>
        </>}
      </aside>
      <section className="patient-panel clinical-document">
        <h2>{doctor ? 'Consultation documentation' : visit.sessionNumber ? `Session ${visit.sessionNumber} of ${visit.totalSessions} · Documentation` : 'Session documentation'}</h2>
        {readOnly ? recordedFields.length > 0
          ? <dl className="clinical-review">{recordedFields.map(([key, label]) =>
            <div key={key}><dt>{label}</dt><dd className="clinical-text">{fields[key]}</dd></div>)}</dl>
          : <p>No documentation has been recorded.</p>
          : <>
          {!editable && !completed && <p>Start {doctor ? 'the consultation' : 'the session'} to enter documentation.</p>}
          <form id="clinical-document" className="clinician-form" onSubmit={submit}>
          {fieldsForRole.map(([key, label]) => <label key={key}>{label}
            <textarea name={key} value={fields[key] ?? ''} maxLength={6000} rows={key === 'observations' ? 4 : 2}
              readOnly={!editable} disabled={action.busy} onChange={event => change(key, event.target.value)} />
          </label>)}
          {editable && summaryExists && <label className="clinical-release">
            <input type="checkbox" checked={release} onChange={event => setRelease(event.target.checked)} />
            I reviewed the patient-visible {doctor ? 'summary and any follow-up instructions' : 'session summary'} for release on completion.
          </label>}
          </form>
          {doctor && (editable || completed) && <ReferralBuilder appointmentId={visit.id} />}
        </>}
      </section>
      <aside className="patient-panel clinical-side">
        <h2><ClipboardCheck size={20} aria-hidden="true" /> {doctor ? 'Appointment overview' : 'Session overview'}</h2>
        <dl className="clinician-details">
          <div><dt>Status</dt><dd>{displayStatus(visit.status)}</dd></div>
          <div><dt>Scheduled start</dt><dd>{visitDate(visit.startsAt)} IST</dd></div>
          <div><dt>Scheduled duration</dt><dd>{duration} minutes</dd></div>
          {visit.location && <div><dt>Location</dt><dd>{visit.location}</dd></div>}
          {detail.startedAt && <div><dt>Started</dt><dd>{visitDate(detail.startedAt)} IST</dd></div>}
          {detail.completedAt && <div><dt>Completed</dt><dd>{visitDate(detail.completedAt)} IST</dd></div>}
        </dl>
        {doctor && <div className="clinical-checklist"><h3>Clinical checklist</h3>
          <p>{fields.reason?.trim() ? 'Reason recorded' : 'Record the consultation reason'}</p>
          <p>{summaryExists ? 'Patient-visible summary entered' : 'Patient-visible summary is optional'}</p>
        </div>}
        {!doctor && <>
          <details className="clinical-checklist">
            <summary>Previous observations</summary>
            {detail.previous?.length ? detail.previous.map(previous => <div key={previous.number}>
              <h3>Session {previous.number}</h3><p className="clinical-text">{previous.observations || previous.summary || 'No observations recorded.'}</p>
            </div>) : <p>No previous observations on file.</p>}
          </details>
          {editable && <div className="clinical-concern">
            <h3><ShieldAlert size={18} aria-hidden="true" /> Clinical concern</h3>
            <p>Reporting pauses the session and alerts the referring clinician.</p>
            <label>Concern details<textarea rows={3} maxLength={6000} value={fields.concern ?? ''} onChange={event => change('concern', event.target.value)} /></label>
            <button type="button" className="button button-secondary" disabled={action.busy || !fields.concern?.trim()} onClick={() => perform('concern')}>
              Report clinical concern
            </button>
          </div>}
        </>}
      </aside>
    </div>
  </article>;
}

function ReferralBuilder({ appointmentId }: { appointmentId: string }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<string>();
  return <section className="clinical-referral">
    <h3><FileText size={18} aria-hidden="true" /> Therapy referral</h3>
    {created ? <Link className="patient-text-link" to={`/workspace/doctor/programmes/${created}`}>View created treatment programme</Link>
      : !open ? <button type="button" className="button button-secondary" onClick={() => setOpen(true)}>Create treatment programme</button>
      : <ReferralForm appointmentId={appointmentId} onCreate={setCreated} />}
  </section>;
}

function ReferralForm({ appointmentId, onCreate }: { appointmentId: string; onCreate: (id: string) => void }) {
  const candidates = useClinicalQuery('verified-therapists', readCandidates);
  const action = useClinicalAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void action.run(async () => {
      onCreate(await programmeAction('doctor', 'create', appointmentId, {
        title: String(form.get('title') ?? '').trim(), instructions: String(form.get('instructions') ?? '').trim(),
        total: Number(form.get('total')), therapist: String(form.get('therapist') ?? ''),
      }));
    });
  }
  if (candidates.error) return <QueryError retry={candidates.refresh} />;
  if (candidates.loading) return <p role="status">Loading verified therapists…</p>;
  if (!candidates.data?.length) return <p>No verified therapists are available for referral.</p>;
  return <form className="clinician-form" onSubmit={submit}>
    <label>Programme title<input name="title" type="text" required maxLength={120} /></label>
    <label>Prescribed sessions<input name="total" type="number" min={1} max={40} required /></label>
    <label>Recommend a therapist<select required name="therapist" defaultValue="">
      <option value="" disabled>Select a verified therapist</option>
      {candidates.data.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
    </select></label>
    <label>Treatment instructions<textarea name="instructions" required maxLength={5000} rows={3} /></label>
    <button type="submit" className="patient-primary" disabled={action.busy}>Send recommendation to patient</button>
    {action.error && <p className="form-error" role="alert">{action.error}</p>}
  </form>;
}
