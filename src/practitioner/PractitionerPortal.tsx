import { useEffect, useState, useRef, type ReactNode } from 'react';
import {
  Bell, CalendarDays, ChevronRight, ClipboardList, CreditCard, HeartPulse, LayoutGrid,
  Leaf, Menu, Settings, Stethoscope, UserRound, UsersRound, X,
} from 'lucide-react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { ThemeControl } from '../ui/ThemeControl';
import { ClinicalWorkspace } from './ClinicalWorkspace';
import { markNotice, readDashboard, readDoctorPatients, readNotices, readProgrammes, readSchedule } from './data';
import { clinicalPath, displayStatus, money, visitDate, workspaceName } from './display';
import { PractitionerDashboard, VerificationRequired } from './PractitionerDashboard';
import { ProgrammeView, QueryError } from './Programmes';
import { useClinicalAction, useClinicalQuery } from './queries';
import type { DashboardData, Notice, PractitionerRole } from './types';
import '../patient/patient.css';
import './practitioner.css';

const pageNav = {
  doctor: [
    ['', 'Overview', LayoutGrid], ['appointments', 'Appointments', CalendarDays], ['patients', 'My patients', UsersRound],
    ['consultations', 'Consultations', Stethoscope], ['referrals', 'Therapy referrals', ClipboardList],
    ['programmes', 'Treatment monitoring', HeartPulse], ['queue', 'Clinical updates', Bell],
  ],
  therapist: [
    ['', 'Overview', LayoutGrid], ['sessions', 'My sessions', CalendarDays], ['patients', 'Assigned patients', UsersRound],
    ['referrals', 'Doctor referrals', ClipboardList], ['programmes', 'Treatment programmes', HeartPulse],
    ['queue', 'Referral queue', Bell],
  ],
} as const;

export function PractitionerPortal({ role, userId, signOut, canSwitch }: {
  role: PractitionerRole; userId: string; signOut: ReactNode; canSwitch: boolean;
}) {
  const slug = useParams()['*'] ?? '';
  const [section, id, extra] = slug.replace(/\/$/, '').split('/');
  const root = `/workspace/${role}`;
  const label = workspaceName(role);
  const isVisit = !extra && !!id && section === (role === 'doctor' ? 'consultations' : 'sessions');
  const links = pageNav[role];
  const pageName = isVisit ? role === 'doctor' ? 'Clinical consultation' : 'Therapy session'
    : links.find(([path]) => path === section)?.[1]
      ?? ({ profile: 'My profile', settings: 'Settings', notifications: 'Notifications', earnings: 'Earnings' } as Record<string, string>)[section];
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const dashboard = useClinicalQuery(`${role}/${userId}/${section}`, signal => readDashboard(role, signal));
  const notices = useClinicalQuery(`${userId}/${section}`, signal => readNotices(userId, signal));
  const identity = dashboard.data?.identity;

  useEffect(() => {
    setMenuOpen(false);
    document.title = `${pageName ?? 'Workspace'} · ${label} · Ayuzee`;
    main.current?.focus({ preventScroll: true });
  }, [section, id, pageName, label]);

  const initials = identity?.name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
  const unread = notices.data?.filter(notice => !notice.read).length ?? 0;
  const valid = !!pageName && !extra && (!id || isVisit || section === 'programmes');
  const requiresVerification = !!section && identity?.verified === false
    && !['profile', 'settings', 'notifications'].includes(section);

  return <div className={`patient-shell clinician-shell${isVisit ? ' clinician-detail-shell' : ''}`} onKeyDown={event => {
    if (event.key === 'Escape' && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); }
  }}>
    <header className="patient-topbar clinician-topbar">
      <button ref={menuButton} className="patient-menu" type="button" aria-controls="practitioner-sidebar"
        aria-expanded={menuOpen} aria-label={menuOpen ? 'Close workspace navigation' : 'Open workspace navigation'}
        onClick={() => setMenuOpen(open => !open)}>
        {menuOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
      </button>
      <Link className="brand clinician-topbrand" to={root} aria-label={`Ayuzee ${label.toLowerCase()} home`}>
        <span>ayuzee<span className="brand-dot">.</span></span>
      </Link>
      <p className="patient-crumb">{label} workspace <span aria-hidden="true"> / </span>{pageName ?? 'Page unavailable'}</p>
      <div className="patient-top-actions">
        <ThemeControl />
        <NavLink className="clinician-notice" to={`${root}/notifications`} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell size={20} aria-hidden="true" />{unread > 0 && <span aria-hidden="true" />}
        </NavLink>
        <Link className="patient-avatar" to={`${root}/profile`} aria-label="My practitioner profile">
          {initials || <UserRound size={19} aria-hidden="true" />}
        </Link>
      </div>
    </header>
    <aside className="patient-sidebar clinician-sidebar" id="practitioner-sidebar" data-open={menuOpen}
      onClick={event => { if (event.target instanceof Element && event.target.closest('a')) setMenuOpen(false); }}>
      <Link className="brand patient-brand" to={root} aria-label={`Ayuzee ${label.toLowerCase()} overview`}>
        <span className="brand-symbol"><Leaf size={24} aria-hidden="true" /></span>
        <span>ayuzee<span className="brand-dot">.</span></span>
      </Link>
      <nav className="patient-nav" aria-label={`${label} navigation`}>
        {canSwitch ? <Link className="workspace-switch" to="/workspaces"><span><small>Current workspace</small>{label} portal</span>
          <ChevronRight size={16} aria-hidden="true" /></Link> : <p>Current workspace · {label}</p>}
        <p>{role === 'doctor' ? 'Clinical workspace' : 'Therapy workspace'}</p>
        {links.map(([path, name, Icon]) => <NavLink end={!path} key={path} to={path ? `${root}/${path}` : root}>
          <Icon size={19} aria-hidden="true" />{name}
        </NavLink>)}
        <p>Practice management</p>
        <NavLink to={`${root}/earnings`}><CreditCard size={19} aria-hidden="true" /> Earnings</NavLink>
        <p className="patient-nav-account">Account</p>
        <NavLink to={`${root}/profile`}><UserRound size={19} aria-hidden="true" /> My profile</NavLink>
        <NavLink to={`${root}/settings`}><Settings size={19} aria-hidden="true" /> Settings</NavLink>
        <Link to="/store">Personal shopping</Link>
        {signOut}
      </nav>
      <Link className="patient-identity" to={`${root}/profile`}>
        <span className="patient-avatar" aria-hidden="true">{initials || <UserRound size={19} />}</span>
        <span><strong>{identity?.name ?? `${label} account`}</strong><small>{identity?.verified ? 'Verified practitioner' : 'Practitioner account'}</small></span>
      </Link>
    </aside>
    <main id="main-content" ref={main} tabIndex={-1} className="patient-main clinician-main">
      {!valid ? <section className="patient-panel"><h1>Page unavailable</h1><Link className="patient-text-link" to={root}>Go to overview</Link></section>
        : requiresVerification ? <><h1 className="patient-page-title">{pageName}</h1><VerificationRequired role={role} /></>
        : isVisit ? <ClinicalWorkspace role={role} id={id} readOnly />
        : section === '' ? dashboard.error ? <><h1 className="patient-page-title">{label} dashboard</h1><QueryError retry={dashboard.refresh} /></>
          : dashboard.loading ? <DashboardLoading />
          : dashboard.data ? <PractitionerDashboard role={role} data={dashboard.data} />
            : <section className="patient-panel"><h1>{label} overview</h1><p>This practitioner profile is unavailable.</p></section>
        : <><h1 className="patient-page-title">{pageName}</h1>
          {['appointments', 'sessions', 'consultations'].includes(section) && <PractitionerSchedule role={role} />}
          {section === 'patients' && <PractitionerPatients role={role} />}
          {(section === 'programmes' || section === 'referrals') && <ProgrammeView role={role} id={id} referrals={section === 'referrals'} readOnly />}
          {section === 'queue' && !dashboard.error && <PractitionerQueue data={dashboard.data} />}
          {section === 'earnings' && dashboard.loading && <p role="status">Loading earnings…</p>}
          {section === 'earnings' && !dashboard.loading && !dashboard.error && <section className="patient-panel">
            <h2>This month</h2>
            <p>{dashboard.data?.earnings ? money(dashboard.data.earnings.amount, dashboard.data.earnings.currency) : 'Earnings data is unavailable.'}</p>
          </section>}
          {section === 'profile' && dashboard.loading && <p role="status">Loading profile…</p>}
          {section === 'profile' && !dashboard.loading && !dashboard.error && <section className="patient-panel">
            <h2>{identity?.name ?? `${label} account`}</h2>
            <p>{identity?.verified ? 'Verified practitioner' : 'Verification has not been confirmed.'}</p>
          </section>}
          {section === 'settings' && <section className="patient-panel"><h2>Appearance</h2><ThemeControl /></section>}
          {section === 'notifications' && <PractitionerNotices notices={notices.data} retry={notices.refresh} error={!!notices.error} />}
          {(section === 'earnings' || section === 'profile' || section === 'queue') &&
            dashboard.error && <QueryError retry={dashboard.refresh} />}
        </>}
    </main>
    <nav className="clinician-bottom" aria-label="Quick workspace navigation">
      <NavLink to={root} end><LayoutGrid size={19} aria-hidden="true" /> Home</NavLink>
      <NavLink to={`${root}/${role === 'doctor' ? 'appointments' : 'sessions'}`}>
        <CalendarDays size={19} aria-hidden="true" />{role === 'doctor' ? 'Schedule' : 'Sessions'}
      </NavLink>
      <NavLink to={`${root}/${role === 'doctor' ? 'patients' : 'referrals'}`}>
        <UsersRound size={19} aria-hidden="true" />{role === 'doctor' ? 'Patients' : 'Referrals'}
      </NavLink>
      <button type="button" aria-controls="practitioner-sidebar" aria-expanded={menuOpen} onClick={() => {
        setMenuOpen(!menuOpen);
        if (!menuOpen) menuButton.current?.focus();
      }}><Menu size={19} aria-hidden="true" /> Menu</button>
    </nav>
  </div>;
}

function DashboardLoading() {
  return <div role="status" className="clinician-stack clinician-loading">
    <h1 className="patient-page-title">Loading your workspace…</h1>
    <div className="clinician-loading-grid" aria-hidden="true">{[0, 1, 2, 3].map(key => <div className="patient-panel skeleton" key={key} />)}</div>
    <div className="patient-panel skeleton" aria-hidden="true" />
  </div>;
}

function PractitionerSchedule({ role }: { role: PractitionerRole }) {
  const state = useClinicalQuery(role, signal => readSchedule(role, signal));
  if (state.error) return <QueryError retry={state.refresh} />;
  if (state.loading) return <p role="status">Loading schedule…</p>;
  const rows = state.data ?? [];
  return <section className="patient-panel">
    <h2>{role === 'doctor' ? 'Recent and upcoming appointments' : 'Recent and upcoming sessions'}</h2>
    {!rows.length && <p>Your assigned visits will appear here.</p>}
    <ul className="clinician-rows">{rows.map(visit => <li key={visit.id}>
      <div><strong>{visit.patient}</strong><p>{visit.service} · {visitDate(visit.startsAt)} IST</p></div>
      <span>{displayStatus(visit.status)}</span>
      <Link className="patient-text-link" to={clinicalPath(role, visit.id)}>View {role === 'doctor' ? 'visit' : 'session'} <ChevronRight size={16} aria-hidden="true" /></Link>
    </li>)}</ul>
  </section>;
}

function PractitionerPatients({ role }: { role: PractitionerRole }) {
  const state = useClinicalQuery(role, async signal => {
    if (role === 'doctor') return { patients: await readDoctorPatients(signal), programmes: [] };
    const [active, completed] = await Promise.all([
      readProgrammes(role, signal, undefined, 'active'),
      readProgrammes(role, signal, undefined, 'completed'),
    ]);
    return { patients: [], programmes: [...active, ...completed] };
  });
  if (state.error) return <QueryError retry={state.refresh} />;
  if (!state.data) return <p role="status">Loading patients…</p>;
  const { patients, programmes } = state.data;
  return <section className="patient-panel">
    <h2>{role === 'doctor' ? 'Patients from your consultations' : 'Patients with accepted programmes'}</h2>
    <ul className="clinician-rows">
      {role === 'doctor' ? patients.map(person => <li key={person.id}><strong>{person.name}</strong></li>)
        : programmes.map(item => <li key={item.id}><strong>{item.patient}</strong>
          <Link className="patient-text-link" to={`/workspace/therapist/programmes/${item.id}`}>{item.title}</Link></li>)}
    </ul>
    {!(role === 'doctor' ? patients.length : programmes.length) && <p>No assigned patients yet.</p>}
  </section>;
}

function PractitionerQueue({ data }: { data?: DashboardData | null }) {
  if (data === undefined) return <p role="status">Loading queue…</p>;
  return <section className="patient-panel"><h2>Items to review</h2>
    {!data?.queue.length && <p>No items to review.</p>}
    <ul className="clinician-rows">{data?.queue.map(item => <li key={item.id}>
      <div><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}</div>
      <Link className="patient-text-link" to={item.href}>Open item <ChevronRight size={16} aria-hidden="true" /></Link>
    </li>)}</ul>
  </section>;
}

function PractitionerNotices({ notices, error, retry }: { notices?: Notice[]; error: boolean; retry: () => void }) {
  const action = useClinicalAction();
  if (error) return <QueryError retry={retry} />;
  if (!notices) return <p role="status">Loading notifications…</p>;
  return <section className="patient-panel"><h2>Recent notifications</h2>
    {action.error && <p className="form-error" role="alert">{action.error}</p>}
    {!notices.length && <p>You’re up to date.</p>}
    <ul className="clinician-rows">{notices.map(notice => <li key={notice.id}>
      <div><strong>{notice.title}</strong><p>{visitDate(notice.date)} IST</p></div>
      {!notice.read && <button type="button" className="button button-secondary" disabled={action.busy}
        onClick={() => void action.run(async () => { await markNotice(notice.id); retry(); })}>Mark as read</button>}
    </li>)}</ul>
  </section>;
}
