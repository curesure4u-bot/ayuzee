import {
  ArrowRight, CalendarCheck, CalendarDays, CalendarPlus, ChevronRight, Clock3, FileText, Leaf,
  MapPin, Navigation, Pill, Stethoscope, UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Appointment, PatientOverviewData, PatientProfile } from './types';
import './patient-overview.css';

const patientPath = '/workspace/patient';
const summaryCards = [
  { key: 'upcoming', title: 'Upcoming appointments', description: 'Scheduled appointments', icon: CalendarDays, path: '/appointments' },
  { key: 'completed', title: 'Completed visits', description: 'Your consultation history', icon: CalendarCheck, path: '/appointments' },
  { key: 'prescriptions', title: 'Prescriptions', description: 'Issued prescriptions', icon: Pill, path: '/prescriptions' },
  { key: 'records', title: 'Medical records', description: 'Available medical records', icon: FileText, path: '/records' },
] as const;

const quickActions = [
  { title: 'Find a doctor', description: 'Browse practitioners', path: '/doctors', icon: Stethoscope },
  { title: 'Explore therapies', description: 'Discover care options', path: '/therapies', icon: Leaf },
  { title: 'View prescriptions', description: 'See your treatment instructions', path: '/prescriptions', icon: Pill },
] as const;

const statusLabels: Record<string, string> = {
  held: 'Slot held', payment_pending: 'Payment pending', confirmed: 'Confirmed', in_progress: 'In progress',
  completed: 'Completed', cancelled: 'Cancelled', expired: 'Expired', no_show: 'Missed visit',
};
const countFormat = new Intl.NumberFormat('en-IN');
const mapOrigins = new Set(['https://www.google.com', 'https://maps.google.com', 'https://maps.apple.com', 'https://www.openstreetmap.org']);

function safeDirections(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (!mapOrigins.has(url.origin) || url.username || url.password) return undefined;
    if (url.origin === 'https://www.google.com' && !/^\/maps(?:\/|$)/.test(url.pathname)) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

function appointmentLink(id: string) {
  return `${patientPath}/appointments?visit=${encodeURIComponent(id)}`;
}

function formatDate(value: string, options: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  try {
    return new Intl.DateTimeFormat('en-IN', options).format(date);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    const { timeZone: _timeZone, ...localOptions } = options;
    return new Intl.DateTimeFormat('en-IN', localOptions).format(date);
  }
}

function DateLabel({ value }: { value: string }) {
  const date = formatDate(value, { day: 'numeric', month: 'short', year: 'numeric' });
  return date ? <time dateTime={value}>{date}</time> : <span>Date unavailable</span>;
}

function AppointmentCard({ appointment }: { appointment: Appointment | null }) {
  const directions = safeDirections(appointment?.directionsUrl);
  const doctorImage = appointment?.doctorImage;
  const portrait = doctorImage && /^\/(?:images|assets)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:avif|jpe?g|png|webp)$/iu.test(doctorImage) ? doctorImage : undefined;
  const date = appointment && formatDate(appointment.startsAt, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: appointment.timezone,
  });
  const time = appointment && formatDate(appointment.startsAt, {
    hour: 'numeric', minute: '2-digit', timeZone: appointment.timezone, timeZoneName: 'short',
  });
  const status = appointment && Object.hasOwn(statusLabels, appointment.status) ? statusLabels[appointment.status] : undefined;

  return <section className="patient-overview-panel patient-next-visit" aria-labelledby="patient-next-heading">
    <div className="patient-panel-heading">
      <h2 id="patient-next-heading"><CalendarDays size={20} aria-hidden="true" />Next appointment</h2>
      {status && <span className="patient-next-status">{status}</span>}
    </div>
    {appointment ? <>
      <div className="patient-next-practitioner">
        <span className="patient-next-avatar" aria-hidden="true">
          <UserRound size={24} />
          {portrait && <img key={portrait} src={portrait} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
        </span>
        <div>
          <h3>{appointment.doctor}</h3>
          <p>{appointment.specialty || appointment.service}</p>
          {appointment.specialty && appointment.specialty !== appointment.service && <p>{appointment.service}</p>}
        </div>
      </div>
      <ul className="patient-next-details" role="list" aria-label="Appointment details">
        <li><CalendarDays size={16} aria-hidden="true" />{date ? <time dateTime={appointment.startsAt}>{date}</time> : 'Date unavailable'}</li>
        <li><Clock3 size={16} aria-hidden="true" />{time ? <time dateTime={appointment.startsAt}>{time}</time> : 'Time unavailable'}</li>
        <li><MapPin size={16} aria-hidden="true" />{appointment.clinic}</li>
      </ul>
      <div className="patient-next-actions">
        <Link className="patient-next-link patient-next-link-primary" to={appointmentLink(appointment.id)}>View appointment <ArrowRight size={17} aria-hidden="true" /></Link>
        {directions && <a className="patient-next-link" href={directions} target="_blank" rel="noreferrer"><Navigation size={16} aria-hidden="true" /> Directions<span className="visually-hidden"> (opens in a new tab)</span></a>}
      </div>
    </> : <>
      <div className="patient-next-practitioner">
        <span className="patient-next-avatar" aria-hidden="true"><CalendarPlus size={24} /></span>
        <div><h3>No upcoming appointments</h3><p>Find a practitioner for your next visit.</p></div>
      </div>
      <div className="patient-next-actions">
        <Link className="patient-next-link patient-next-link-primary" to={`${patientPath}/doctors`}>Find a doctor <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
    </>}
  </section>;
}

function OverviewLoading() {
  return <>
    <p className="visually-hidden" role="status">Loading your overview…</p>
    <div className="patient-overview-content" aria-hidden="true">
      <div className="patient-overview-metrics">
        {summaryCards.map(({ key }) => <div key={key} className="patient-overview-metric patient-overview-panel">
          <span className="patient-overview-metric-top"><span className="skeleton patient-overview-placeholder-label" /><span className="skeleton patient-overview-placeholder-icon" /></span>
          <span className="skeleton patient-overview-placeholder-number" />
          <span className="skeleton patient-overview-placeholder-label" />
        </div>)}
      </div>
      <div className="patient-overview-columns">
        <div className="patient-overview-panel patient-next-visit patient-overview-placeholder-panel">
          <span className="skeleton patient-overview-placeholder-title" />
          <span className="skeleton patient-overview-placeholder-label" />
          <span className="skeleton patient-overview-placeholder-label" />
        </div>
        <div className="patient-overview-panel patient-overview-placeholder-panel">
          <span className="skeleton patient-overview-placeholder-title" />
          <div className="patient-quick-grid">
            {quickActions.map(({ path }) => <span className="skeleton patient-overview-placeholder-action" key={path} />)}
          </div>
        </div>
      </div>
      <div className="patient-overview-columns">
        {['journey', 'prescriptions'].map(key => <div key={key} className="patient-overview-panel patient-overview-placeholder-panel">
          <span className="skeleton patient-overview-placeholder-title" />
          <span className="skeleton patient-overview-placeholder-label" />
        </div>)}
      </div>
    </div>
  </>;
}

export function PatientOverview({ profile, overview, loading }: {
  profile?: PatientProfile;
  overview?: PatientOverviewData;
  loading: boolean;
}) {
  const givenName = loading ? undefined : profile?.name.trim().split(/\s+/u)[0];

  return <div className="patient-overview">
    <div className="patient-overview-heading">
      <div>
        <h1>{givenName ? `Welcome back, ${givenName}` : 'Welcome back'}</h1>
        <p>Here’s an overview of your health journey.</p>
      </div>
      <Link className="patient-primary" to={`${patientPath}/doctors`}><CalendarPlus size={19} aria-hidden="true" />Book appointment</Link>
    </div>
    {loading ? <OverviewLoading /> : overview && <div className="patient-overview-content">
      <ul className="patient-overview-metrics" role="list" aria-label="Care summary">
        {summaryCards.map(({ key, title, description, icon: Icon, path }) => <li key={key}>
          <Link className="patient-overview-metric patient-overview-panel" to={`${patientPath}${path}`}>
            <span className="patient-overview-metric-top"><span className="patient-metric-label">{title}</span><span className="patient-metric-icon"><Icon size={21} aria-hidden="true" /></span></span>
            <span className="patient-metric-count">{countFormat.format(overview.counts[key])}</span>
            <span className="patient-metric-description">{description}</span>
          </Link>
        </li>)}
      </ul>
      <div className="patient-overview-columns">
        <AppointmentCard appointment={overview.next} />
        <section className="patient-overview-panel" aria-labelledby="patient-quick-heading">
          <h2 id="patient-quick-heading">Quick actions</h2>
          <ul className="patient-quick-grid" role="list">
            {quickActions.map(({ title, description, path, icon: Icon }) => <li key={path}>
              <Link to={`${patientPath}${path}`}>
                <span className="patient-metric-icon"><Icon size={19} aria-hidden="true" /></span>
                <span className="patient-quick-description"><strong>{title}</strong><span>{description}</span></span>
                <ChevronRight className="patient-quick-arrow" size={17} aria-hidden="true" />
              </Link>
            </li>)}
          </ul>
        </section>
      </div>
      <div className="patient-overview-columns">
        <section className="patient-overview-panel" aria-labelledby="patient-journey-heading">
          <div className="patient-panel-heading">
            <h2 id="patient-journey-heading">Your health journey</h2>
            <Link className="patient-panel-link" to={`${patientPath}/appointments`}>All visits <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          {overview.journey.length > 0 ? <ol className="patient-journey-list" role="list">
            {overview.journey.map(entry => <li key={entry.id}>
              <Link to={appointmentLink(entry.appointmentId)}>
                <span className="patient-journey-description"><strong>{entry.title}</strong><span>{entry.description}</span></span>
                <DateLabel value={entry.date} />
              </Link>
            </li>)}
          </ol> : <div className="patient-overview-empty">
            <span className="patient-metric-icon" aria-hidden="true"><CalendarCheck size={20} /></span>
            <div><h3>No visits yet</h3><p>Your completed visits will appear here.</p></div>
          </div>}
        </section>
        <section className="patient-overview-panel" aria-labelledby="patient-recent-rx-heading">
          <div className="patient-panel-heading">
            <h2 id="patient-recent-rx-heading">Recent prescriptions</h2>
            <Link className="patient-panel-link" to={`${patientPath}/prescriptions`}>View all <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          {overview.recentPrescriptions.length > 0 ? <ul className="patient-recent-rx-list" role="list">
            {overview.recentPrescriptions.map(prescription => <li key={prescription.id}>
              <Link to={`${patientPath}/prescriptions?visit=${encodeURIComponent(prescription.appointmentId)}`}>
                <span className="patient-metric-icon" aria-hidden="true"><FileText size={18} /></span>
                <span className="patient-recent-rx-description">
                  <strong>{prescription.reference}</strong>
                  <span>{prescription.doctor && <>{prescription.doctor}<span aria-hidden="true"> · </span></>}<DateLabel value={prescription.issuedAt} /></span>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </Link>
            </li>)}
          </ul> : <div className="patient-overview-empty">
            <span className="patient-metric-icon" aria-hidden="true"><Pill size={20} /></span>
            <div><h3>No prescriptions yet</h3><p>Released prescriptions will appear here.</p></div>
          </div>}
        </section>
      </div>
    </div>}
  </div>;
}
