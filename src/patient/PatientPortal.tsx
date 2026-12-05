import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronRight, CircleAlert, CreditCard, Download, FileText, Folder, LayoutGrid, Leaf, Menu, Plus, Search, Settings, UserRound, X } from 'lucide-react';
import { Link, NavLink, useParams, useSearchParams } from 'react-router-dom';
import { ThemeControl } from '../ui/ThemeControl';
import { PatientOverview } from './PatientOverview';
import { loadPatientPage, patientPageSize } from './data';
import type { PatientData, PatientPage, Prescription } from './types';
import './patient.css';

const base = '/workspace/patient';
const uuid = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
const pages = {
  overview: { label: 'Overview', Icon: LayoutGrid },
  doctors: { label: 'Find a doctor', Icon: Plus },
  therapies: { label: 'Explore therapies', Icon: Leaf },
  appointments: { label: 'Appointments', Icon: CalendarDays },
  prescriptions: { label: 'Prescriptions', Icon: FileText },
  records: { label: 'Medical records', Icon: Folder },
  payments: { label: 'Payments', Icon: CreditCard },
  profile: { label: 'My profile', Icon: UserRound },
  settings: { label: 'Settings', Icon: Settings },
};
const workspacePages = ['overview', 'doctors', 'therapies', 'appointments', 'prescriptions', 'records', 'payments'] as const;
const accountPages = ['profile', 'settings'] as const;

type PageState = { request: string; data?: PatientData; failed?: boolean };

function pathFor(page: PatientPage) {
  return page === 'overview' ? base : `${base}/${page}`;
}

function PatientLink({ page }: { page: PatientPage }) {
  const { label, Icon } = pages[page];
  return <NavLink to={pathFor(page)} end><Icon size={20} aria-hidden="true" /> {label}</NavLink>;
}

export function PatientPortal({ userId, canSwitchWorkspace, signOut }: {
  userId: string; canSwitchWorkspace: boolean; signOut: ReactNode;
}) {
  const route = useParams()['*']?.replace(/\/$/, '') || 'overview';
  const page = (Object.hasOwn(pages, route) ? route : null) as PatientPage | null;
  const [params, setParams] = useSearchParams();
  const term = (params.get('q') ?? '').trim().slice(0, 100);
  const visit = params.get('visit') ?? '';
  const selectedId = uuid.test(visit) ? visit : '';
  const therapy = params.get('therapy') ?? '';
  const therapyId = page === 'doctors' && uuid.test(therapy) ? therapy : undefined;
  const offset = Math.min(10000, Math.max(0, Number.parseInt(params.get('offset') ?? '', 10) || 0));
  const requestId = JSON.stringify([page, term, selectedId, therapyId, offset]);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<PageState>();
  const [menuOpen, setMenuOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const menu = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!page) return;
    const request = new AbortController();
    void loadPatientPage(page, userId, request.signal, { search: term, selectedId, therapyId, offset })
      .then(data => { if (!request.signal.aborted) setResult({ request: requestId, data }); })
      .catch(() => { if (!request.signal.aborted) setResult({ request: requestId, failed: true }); });
    return () => request.abort();
  }, [page, userId, requestId, retry, term, selectedId, therapyId, offset]);

  useEffect(() => {
    document.title = `${page ? pages[page].label : 'Patient portal'} · Ayuzee`;
    setMenuOpen(false);
    main.current?.focus({ preventScroll: true });
    return () => { document.title = 'Account access · Ayuzee'; };
  }, [page]);

  const profile = result?.data?.profile;
  const current = result?.request === requestId ? result : undefined;
  const name = profile?.name;
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
  const currentLabel = page ? pages[page].label : 'Page unavailable';

  function changeQuery(next: Record<string, string>) {
    setParams(next);
  }

  function closeMenu() {
    setMenuOpen(false);
    menu.current?.focus();
  }

  return <div className="patient-shell" onKeyDown={event => {
    if (menuOpen && event.key === 'Escape' && event.target instanceof Element &&
      event.target.closest('#patient-navigation, .patient-menu')) {
      event.preventDefault();
      closeMenu();
    }
  }}>
    <header className="patient-topbar">
      <button className="patient-menu" ref={menu} type="button" aria-label={menuOpen ? 'Close patient navigation' : 'Open patient navigation'}
        aria-expanded={menuOpen} aria-controls="patient-navigation" onClick={() => setMenuOpen(open => !open)}>
        {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
      <p className="patient-crumb"><span>Patient portal</span><span aria-hidden="true"> / </span><span>{currentLabel}</span></p>
      <div className="patient-top-actions">
        {page !== 'settings' && <ThemeControl />}
        <Link to={pathFor('profile')} className="patient-avatar" aria-label="My patient profile">
          {initials || <UserRound size={20} aria-hidden="true" />}
        </Link>
      </div>
    </header>
    <aside className="patient-sidebar" id="patient-navigation" data-open={menuOpen}
      onClick={event => {
        if (event.target instanceof Element && event.target.closest('a')) {
          setMenuOpen(false);
          if (menuOpen) main.current?.focus({ preventScroll: true });
        }
      }}>
      <Link className="brand patient-brand" to={base} aria-label="Ayuzee patient overview">
        <span className="brand-symbol"><Leaf size={26} aria-hidden="true" /></span>
        <span>ayuzee<span className="brand-dot">.</span></span>
      </Link>
      <nav className="patient-nav" aria-label="Patient navigation">
        <p>Workspace</p>
        {workspacePages.map(item => <PatientLink key={item} page={item} />)}
        <p>Shopping</p>
        <Link to="/store">Ayuzee Store</Link>
        <Link to="/store/prescriptions">Prescribed medicines</Link>
        <Link to="/store/orders">My product orders</Link>
        <Link to="/store/cart">My cart</Link>
        <p className="patient-nav-account">Account</p>
        {accountPages.map(item => <PatientLink key={item} page={item} />)}
        {canSwitchWorkspace && <Link to="/workspaces"><LayoutGrid size={20} aria-hidden="true" /> Switch workspace</Link>}
        {signOut}
      </nav>
      <Link className="patient-identity" to={pathFor('profile')}>
        <span className="patient-avatar" aria-hidden="true">{initials || <UserRound size={20} />}</span>
        <span><strong>{name || 'My profile'}</strong><small>Patient account</small></span>
      </Link>
    </aside>
    <main id="main-content" ref={main} tabIndex={-1} className="patient-main">
      {page === 'overview' && <PatientOverview profile={profile} overview={current?.data?.overview} loading={!current} />}
      {!!page && page !== 'overview' && <h1 className="patient-page-title">{currentLabel}</h1>}
      {!page && <section className="patient-panel"><h1 className="patient-page-title">Page unavailable</h1>
        <Link className="patient-primary" to={base}>Go to overview <ArrowRight size={17} aria-hidden="true" /></Link>
      </section>}
      {page === 'settings' && <section className="patient-panel patient-settings">
        <div><h2>Appearance</h2><p>Switch between light and dark mode.</p></div>
        <ThemeControl />
      </section>}
      {page && page !== 'overview' && !current && <p role="status" className="patient-loading">Loading {currentLabel.toLowerCase()}…</p>}
      {current?.failed && <section className="patient-panel patient-error" role="alert">
        <CircleAlert size={22} aria-hidden="true" />
        <div><h2>Couldn’t load this page</h2><p>Check your connection and try again.</p></div>
        <button className="button button-secondary" onClick={() => { setResult(undefined); setRetry(value => value + 1); }}>Try again</button>
      </section>}
      {page && current?.data && <PatientSection page={page} data={current.data} term={term}
        selectedId={selectedId} therapyId={therapyId} offset={offset} changeQuery={changeQuery} />}
    </main>
  </div>;
}

function dateLabel(value: string, timezone = 'Asia/Kolkata', withTime = false) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' as const } : {}), timeZone: timezone,
  }).format(new Date(value));
}

function formatPayment(amount: number, currency: string) {
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amount / 10 ** digits);
}

function statusLabel(value: string) {
  const normalized = value.replaceAll('_', ' ');
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function downloadPrescription(item: Prescription, patientName: string) {
  const contents = [
    'Ayuzee · Prescription',
    `Reference: ${item.reference}`,
    `Patient: ${patientName}`,
    `Issued: ${dateLabel(item.issuedAt)}`,
    item.doctor && `Practitioner: ${item.doctor}`,
    item.instructions,
    ...((item.items ?? []).map(medicine => [
      medicine.medicine,
      [medicine.dosage, medicine.frequency, medicine.duration].filter(Boolean).join(' · '),
      medicine.instructions,
    ].filter(Boolean).join('\n'))),
  ].filter(Boolean).join('\n\n');
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Ayuzee-prescription-${item.id}.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function DirectorySearch({ label, initialValue, onSearch }: {
  label: string; initialValue: string; onSearch: (value: string) => void;
}) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }
  return <form className="patient-search" role="search" onSubmit={search}>
    <label htmlFor="patient-directory-query">{label}</label>
    <div>
      <input id="patient-directory-query" name="q" type="search" defaultValue={initialValue} maxLength={100} />
      <button type="submit" className="patient-primary"><Search size={18} aria-hidden="true" /> Search</button>
    </div>
  </form>;
}

function PatientSection({ page, data, term, selectedId, therapyId, offset, changeQuery }: {
  page: PatientPage; data: PatientData; term: string; selectedId: string; therapyId?: string; offset: number;
  changeQuery: (next: Record<string, string>) => void;
}) {
  if (page === 'overview' || page === 'settings') return null;
  if (page === 'profile') return <section className="patient-panel">
    <h2>Personal details</h2>
    <dl className="patient-details">
      <div><dt>Full name</dt><dd>{data.profile.name}</dd></div>
      <div><dt>Patient reference</dt><dd>{data.profile.patientReference}</dd></div>
      <div><dt>Date of birth</dt><dd>{data.profile.dateOfBirth ? dateLabel(data.profile.dateOfBirth, 'UTC') : 'Not recorded'}</dd></div>
    </dl>
  </section>;

  const directory = page === 'doctors' || page === 'therapies';
  const items = directory ? data.directory : data[page];
  const applicableParams = { ...(term ? { q: term } : {}), ...(selectedId ? { visit: selectedId } : {}), ...(therapyId ? { therapy: therapyId } : {}) };
  const messages = {
    doctors: 'No doctors found.',
    therapies: 'No therapies found.',
    appointments: 'No appointments to show.',
    prescriptions: 'No prescriptions to show.',
    records: 'No medical records to show.',
    payments: 'No payments to show.',
  };
  return <div className="patient-section">
    {directory && <section className="patient-panel">
      <DirectorySearch key={term} initialValue={term} label={page === 'doctors' ? 'Search by doctor name' : 'Search by therapy name'}
        onSearch={value => changeQuery({ ...(value ? { q: value } : {}), ...(therapyId ? { therapy: therapyId } : {}) })} />
    </section>}
    {therapyId && <Link className="patient-text-link" to={pathFor('doctors')}><X size={16} aria-hidden="true" /> Clear therapy filter</Link>}
    {selectedId && <Link className="patient-text-link" to={pathFor(page)}><ArrowLeft size={16} aria-hidden="true" /> View all {pages[page].label.toLowerCase()}</Link>}
    {!items?.length && <section className="patient-panel patient-empty">
      <h2>{messages[page]}</h2>
      {page === 'appointments' && !selectedId && <Link className="patient-primary" to={pathFor('doctors')}>Find a doctor <ArrowRight size={17} aria-hidden="true" /></Link>}
      {directory && term && <Link className="patient-text-link" to={therapyId ? `${pathFor(page)}?therapy=${therapyId}` : pathFor(page)}>Clear search</Link>}
    </section>}
    {!!items?.length && <ul className="patient-results">
      {directory && data.directory?.map(item => <li className="patient-panel" key={item.id}>
        <h2>{item.name}</h2>
        {item.subtitle && <p>{item.subtitle}</p>}
        {item.description && <p>{item.description}</p>}
        {page === 'therapies' && <Link className="patient-text-link" to={`${base}/doctors?therapy=${encodeURIComponent(item.id)}`}>See doctors for this therapy <ChevronRight size={16} aria-hidden="true" /></Link>}
      </li>)}
      {page === 'appointments' && data.appointments?.map(item => <li className="patient-panel" key={item.id}>
        <div className="patient-row-heading"><h2>{item.service}</h2><span>{statusLabel(item.status)}</span></div>
        <p>{item.doctor} · {item.clinic}</p>
        <p>{dateLabel(item.startsAt, item.timezone, true)}</p>
        <small>Reference {item.reference}</small>
        {item.directionsUrl && <a className="patient-text-link" href={item.directionsUrl}>Get directions <ChevronRight size={16} aria-hidden="true" /></a>}
      </li>)}
      {page === 'prescriptions' && data.prescriptions?.map(item => <li className="patient-panel" key={item.id}>
        <h2>Prescription · {dateLabel(item.issuedAt)}</h2>
        {item.doctor && <p>{item.doctor}</p>}
        {item.instructions && <p>{item.instructions}</p>}
        {!!item.items?.length && <ul className="patient-medicines">
          {item.items.map(medicine => <li key={medicine.id}>
            <strong>{medicine.medicine}</strong>
            <p>{[medicine.dosage, medicine.frequency, medicine.duration].filter(Boolean).join(' · ')}</p>
            {medicine.instructions && <p>{medicine.instructions}</p>}
          </li>)}
        </ul>}
        <div className="patient-record-actions">
          <Link className="patient-text-link" to={`${base}/appointments?visit=${item.appointmentId}`}>View appointment <ChevronRight size={16} aria-hidden="true" /></Link>
          <button className="button button-secondary" type="button" onClick={() => downloadPrescription(item, data.profile.name)}>
            <Download size={16} aria-hidden="true" /> Download text
          </button>
        </div>
      </li>)}
      {page === 'records' && data.records?.map(item => <li className="patient-panel" key={item.id}>
        <h2>{item.title}</h2><p>{dateLabel(item.date)}</p>
        {item.summary && <p>{item.summary}</p>}
        {item.followUp && <p>{item.followUp}</p>}
        {item.appointmentId && <Link className="patient-text-link" to={`${base}/appointments?visit=${item.appointmentId}`}>View appointment <ChevronRight size={16} aria-hidden="true" /></Link>}
      </li>)}
      {page === 'payments' && data.payments?.map(item => <li className="patient-panel" key={item.id}>
        <div className="patient-row-heading"><h2>{formatPayment(item.amount, item.currency)}</h2><span>{statusLabel(item.status)}</span></div>
        <p>{dateLabel(item.date)}</p>
        {item.receiptReference && <p>Receipt {item.receiptReference}</p>}
        <Link className="patient-text-link" to={`${base}/appointments?visit=${item.appointmentId}`}>View appointment <ChevronRight size={16} aria-hidden="true" /></Link>
      </li>)}
    </ul>}
    {!selectedId && (offset > 0 || (items?.length ?? 0) >= patientPageSize) && <nav className="patient-pagination" aria-label="Results pages">
      <button className="button button-secondary" type="button" disabled={offset === 0}
        onClick={() => changeQuery({ ...applicableParams, offset: String(Math.max(0, offset - patientPageSize)) })}>Previous</button>
      <button className="button button-secondary" type="button" disabled={(items?.length ?? 0) < patientPageSize}
        onClick={() => changeQuery({ ...applicableParams, offset: String(offset + patientPageSize) })}>Next</button>
    </nav>}
  </div>;
}
