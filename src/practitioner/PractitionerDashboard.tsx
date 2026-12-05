import {
  ArrowRight, Bell, CalendarCheck, CalendarDays, ChevronRight, CircleCheck, Clock3, ClipboardList,
  HeartPulse, IndianRupee, Leaf, MapPin, Shield, Star, Stethoscope, UserRound, UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProgrammeProgress } from './ProgrammeProgress';
import type { DashboardData, PractitionerRole, Visit } from './types';
import './practitioner-dashboard.css';

const locale = 'en-IN';
const timeZone = 'Asia/Kolkata';
const count = new Intl.NumberFormat(locale);
const calendarDate = new Intl.DateTimeFormat(locale, { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const visitDate = new Intl.DateTimeFormat(locale, { timeZone, weekday: 'short', day: 'numeric', month: 'short' });
const visitTime = new Intl.DateTimeFormat(locale, { timeZone, hour: 'numeric', minute: '2-digit' });
const visitTimeWithZone = new Intl.DateTimeFormat(locale, { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

const statusLabels: Record<string, string> = {
  assigned: 'Assigned', scheduled: 'Scheduled', confirmed: 'Confirmed', in_progress: 'In progress',
  completed: 'Completed', cancelled: 'Cancelled', no_show: 'Missed visit',
};

function visitHref(role: PractitionerRole, visitId: string) {
  return `/workspace/${role}/${role === 'doctor' ? 'consultations' : 'sessions'}/${encodeURIComponent(visitId)}`;
}

function formatDate(value: string, formatter: Intl.DateTimeFormat) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : formatter.format(date);
}

function formatEarnings(earnings: DashboardData['earnings']) {
  if (!earnings || !Number.isFinite(earnings.amount) || !/^[A-Z]{3}$/.test(earnings.currency)) return undefined;
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency: earnings.currency, currencyDisplay: 'narrowSymbol' });
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(earnings.amount / 10 ** fractionDigits);
}

function VisitStatus({ status }: { status: string }) {
  return Object.hasOwn(statusLabels, status) ? <span className="practitioner-visit-status" data-status={status}>{statusLabels[status]}</span> : null;
}

function NextVisit({ role, visit }: { role: PractitionerRole; visit: Visit | null }) {
  const doctor = role === 'doctor';
  const Icon = doctor ? Stethoscope : Leaf;
  const scheduleHref = `/workspace/${role}/${doctor ? 'appointments' : 'sessions'}`;
  const duration = visit ? Math.round((Date.parse(visit.endsAt) - Date.parse(visit.startsAt)) / 60000) : 0;
  return <section className="practitioner-dashboard-card practitioner-next-visit" aria-labelledby="practitioner-next-title">
    <div className="practitioner-card-heading">
      <h2 id="practitioner-next-title"><Icon size={20} aria-hidden="true" />{doctor ? 'Next consultation' : 'Next therapy session'}</h2>
      {visit && <VisitStatus status={visit.status} />}
    </div>
    {visit ? <>
      <div className="practitioner-next-patient">
        <span className="practitioner-card-icon" aria-hidden="true"><UserRound size={24} /></span>
        <div>
          <h3>{visit.patient}</h3>
          <p>{visit.service}</p>
          {!doctor && (visit.sessionNumber ?? 0) > 0 && (visit.totalSessions ?? 0) > 0 && <p>Session {visit.sessionNumber} of {visit.totalSessions}</p>}
          {!doctor && visit.referrer && <p>Referred by {visit.referrer}</p>}
        </div>
      </div>
      <ul className="practitioner-next-details" role="list" aria-label="Visit details">
        <li><CalendarDays size={16} aria-hidden="true" /><time dateTime={visit.startsAt}>{formatDate(visit.startsAt, visitDate)}</time></li>
        <li><Clock3 size={16} aria-hidden="true" /><time dateTime={visit.startsAt}>{formatDate(visit.startsAt, visitTimeWithZone)}</time>{duration > 0 && <span> · {duration} min</span>}</li>
        {visit.location && <li><MapPin size={16} aria-hidden="true" />{visit.location}</li>}
      </ul>
      <div className="practitioner-next-actions">
        <Link className="practitioner-next-link" to={visitHref(role, visit.id)}>{doctor ? 'View appointment' : 'View session'} <ArrowRight size={17} aria-hidden="true" /></Link>
        {!doctor && visit.programmeId && <Link className="practitioner-next-link practitioner-next-link-outline" to={`/workspace/${role}/programmes`}>Treatment programmes</Link>}
      </div>
    </> : <>
      <div className="practitioner-next-patient">
        <span className="practitioner-card-icon" aria-hidden="true"><CalendarDays size={24} /></span>
        <div><h3>{doctor ? 'No upcoming consultations' : 'No upcoming therapy sessions'}</h3><p>Upcoming bookings will appear here.</p></div>
      </div>
      <div className="practitioner-next-actions"><Link className="practitioner-next-link" to={scheduleHref}>View schedule <ArrowRight size={17} aria-hidden="true" /></Link></div>
    </>}
  </section>;
}

function Schedule({ role, visits }: { role: PractitionerRole; visits: Visit[] }) {
  const doctor = role === 'doctor';
  const schedule = [...visits].sort((first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt));
  return <section className="practitioner-dashboard-card practitioner-schedule-card" aria-labelledby="practitioner-schedule-title">
    <div className="practitioner-card-heading">
      <h2 id="practitioner-schedule-title">{doctor ? 'Today’s schedule' : 'Today’s sessions'}</h2>
      <Link className="practitioner-card-link" to={`/workspace/${role}/${doctor ? 'appointments' : 'sessions'}`}>View calendar <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
    {schedule.length ? <ol className="practitioner-schedule-list" role="list">
      {schedule.map(visit => <li key={visit.id}>
        <Link className="practitioner-schedule-row" to={visitHref(role, visit.id)}>
          <time dateTime={visit.startsAt}>{formatDate(visit.startsAt, visitTime)}</time>
          <span className="practitioner-row-copy"><strong>{visit.patient}</strong><span>{visit.service}</span></span>
          <VisitStatus status={visit.status} />
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </li>)}
    </ol> : <div className="practitioner-dashboard-empty"><CalendarDays size={20} aria-hidden="true" /><p>{doctor ? 'No appointments scheduled today.' : 'No sessions scheduled today.'}</p></div>}
  </section>;
}

function AttentionQueue({ role, entries }: { role: PractitionerRole; entries: DashboardData['queue'] }) {
  const doctor = role === 'doctor';
  return <section className="practitioner-dashboard-card" aria-labelledby="practitioner-queue-title">
    <div className="practitioner-card-heading">
      <h2 id="practitioner-queue-title">{doctor ? 'Requires attention' : 'Incoming referrals'}</h2>
      <Link className="practitioner-card-link" to={`/workspace/${role}/queue`}>View all <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
    {entries.length ? <ul className="practitioner-queue-list" role="list">
      {entries.map(entry => <li key={entry.id}>
        <Link to={entry.href}>
          <span className="practitioner-card-icon" aria-hidden="true"><ClipboardList size={19} /></span>
          <span className="practitioner-row-copy"><strong>{entry.title}</strong>{entry.detail && <span>{entry.detail}</span>}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </li>)}
    </ul> : <div className="practitioner-dashboard-empty"><Bell size={20} aria-hidden="true" /><p>{doctor ? 'No items require your attention.' : 'No incoming referrals.'}</p></div>}
  </section>;
}

function ProgrammeSection({ role, programmes }: { role: PractitionerRole; programmes: DashboardData['programmes'] }) {
  const doctor = role === 'doctor';
  return <section className="practitioner-dashboard-card" aria-labelledby="practitioner-programme-title">
    <div className="practitioner-card-heading">
      <h2 id="practitioner-programme-title">{doctor ? 'Treatment monitoring' : 'Active treatment programmes'}</h2>
      <Link className="practitioner-card-link" to={`/workspace/${role}/programmes`}>View all <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
    {programmes.length ? <div className="practitioner-dashboard-programmes">
      {programmes.map(programme => <Link className="practitioner-programme-row" to={`/workspace/${role}/programmes/${programme.id}`} key={programme.id}>
        <span className="practitioner-row-copy"><strong>{programme.patient}</strong><span>{programme.title}</span></span>
        <ProgrammeProgress programme={programme} compact />
        <ChevronRight size={16} aria-hidden="true" />
      </Link>)}
    </div> : <div className="practitioner-dashboard-empty"><HeartPulse size={20} aria-hidden="true" /><p>{doctor ? 'No referred treatment programmes to monitor.' : 'No active treatment programmes.'}</p></div>}
  </section>;
}

function Reputation({ rating }: { rating?: DashboardData['rating'] }) {
  const hasRating = rating && rating.count > 0 && Number.isFinite(rating.average) && rating.average >= 1 && rating.average <= 5;
  return <section className="practitioner-dashboard-card" aria-labelledby="practitioner-reputation-title">
    <h2 id="practitioner-reputation-title">Patient feedback</h2>
    {hasRating ? <div className="practitioner-reputation-value">
      <span className="practitioner-card-icon" aria-hidden="true"><Star size={24} /></span>
      <div><strong>{rating.average.toFixed(1)} <span>out of 5</span></strong><p>{count.format(rating.count)} verified {rating.count === 1 ? 'review' : 'reviews'}</p></div>
    </div> : <div className="practitioner-dashboard-empty"><Star size={20} aria-hidden="true" /><p>{rating?.count === 0 ? 'No verified patient reviews yet.' : 'Verified patient ratings are unavailable.'}</p></div>}
  </section>;
}

export function VerificationRequired({ role }: { role: PractitionerRole }) {
  return <section className="patient-panel clinician-empty">
    <Shield size={24} aria-hidden="true" />
    <h2>Practitioner verification required</h2>
    <p>{role === 'doctor' ? 'Appointments and patient records' : 'Therapy sessions and referrals'} will become available after your practitioner profile is verified.</p>
  </section>;
}

export function PractitionerDashboard({ role, data }: { role: PractitionerRole; data: DashboardData }) {
  const doctor = role === 'doctor';
  const base = `/workspace/${role}`;
  const schedule = doctor ? '/appointments' : '/sessions';
  const today = new Date();
  const earningsValue = formatEarnings(data.earnings);
  const programmes = data.programmes.filter(programme => programme.status === 'active');
  const earnings = {
    title: 'Monthly earnings', value: earningsValue ?? '—',
    detail: earningsValue ? 'This month' : 'No earnings data available', path: '/earnings', icon: IndianRupee,
  };
  const metrics = doctor ? [
    { title: 'Today’s appointments', value: count.format(data.counts.today), detail: `${count.format(data.counts.completedToday)} completed today`, path: schedule, icon: CalendarDays },
    { title: 'Patients treated', value: count.format(data.counts.patients), detail: 'Unique patients', path: '/patients', icon: UsersRound },
    { title: 'Active treatment plans', value: count.format(data.counts.active), detail: 'Referred programmes', path: '/programmes', icon: HeartPulse },
    earnings,
  ] : [
    { title: 'Today’s sessions', value: count.format(data.counts.today), detail: `${count.format(data.counts.completedToday)} completed today`, path: schedule, icon: CalendarDays },
    { title: 'Active programmes', value: count.format(data.counts.active), detail: 'Current treatment plans', path: '/programmes', icon: HeartPulse },
    { title: 'Completed sessions', value: count.format(data.counts.completed), detail: 'All completed sessions', path: schedule, icon: CalendarCheck },
    earnings,
  ];

  return <div className="practitioner-dashboard">
    <div className="practitioner-dashboard-heading">
      <div>
        <h1>{data.identity.name ? `Welcome, ${data.identity.name}` : doctor ? 'Doctor dashboard' : 'Therapist dashboard'}</h1>
        <div className="practitioner-dashboard-context">
          <time dateTime={today.toISOString()}>{calendarDate.format(today)}</time>
          <span className="practitioner-verification" data-verified={data.identity.verified}>
            {data.identity.verified ? <CircleCheck size={15} aria-hidden="true" /> : <Shield size={15} aria-hidden="true" />}
            {data.identity.verified ? 'Verified practitioner' : 'Verification required'}
          </span>
        </div>
      </div>
      {data.identity.verified && <Link className="patient-primary" to={`${base}${schedule}`}><CalendarDays size={19} aria-hidden="true" />Today’s schedule</Link>}
    </div>
    {data.identity.verified ? <>
      <ul className="practitioner-dashboard-metrics" role="list" aria-label={doctor ? 'Practice summary' : 'Session summary'}>
      {metrics.map(({ title, value, detail, path, icon: Icon }) => <li key={title}>
        <Link className="practitioner-dashboard-card practitioner-metric" to={`${base}${path}`}>
          <span className="practitioner-metric-top"><span>{title}</span><span className="practitioner-card-icon"><Icon size={20} aria-hidden="true" /></span></span>
          <strong className="practitioner-metric-value">{value}</strong>
          <small>{detail}</small>
        </Link>
      </li>)}
      </ul>
      <div className="practitioner-dashboard-pair">
        <NextVisit role={role} visit={data.next} />
        <AttentionQueue role={role} entries={data.queue} />
      </div>
      <div className="practitioner-dashboard-pair">
        {doctor ? <><Schedule role={role} visits={data.schedule} /><Reputation rating={data.rating} /></>
          : <><ProgrammeSection role={role} programmes={programmes} /><Schedule role={role} visits={data.schedule} /></>}
      </div>
      {doctor && <ProgrammeSection role={role} programmes={programmes} />}
    </> : <VerificationRequired role={role} />}
  </div>;
}
