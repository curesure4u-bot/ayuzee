import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, ChevronDown, ChevronRight, CircleAlert, CircleCheck,
  ClipboardCheck, FileText, Inbox, LayoutGrid, Leaf, Menu, Search, ShieldCheck, ShoppingBag, UserRound, UsersRound, X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ThemeControl } from '../ui/ThemeControl';
import '../store/store.css';
import './admin.css';

export interface AdminOverview {
  pendingApprovals: number | null;
  activePractitioners: number | null;
  appointmentsToday: number | null;
  openStoreOrders: number | null;
  inbox: { kind: string; label: string; count: number }[];
  attention: { label: string; count: number | null; severity?: 'warning' | 'urgent' }[];
  activity: { label: string; count: number }[];
  applications: { id: string; name: string; kind: string; status: string }[];
}

export interface AdminApplication {
  id: string;
  name: string;
  kind: string;
  status: string;
  authority?: string;
  registrationType?: string;
  registryStatus?: string;
  revision?: number;
  checks: { id: string; label: string; complete: boolean }[];
  canApprove: boolean;
}

export interface AdminDecision {
  id: string;
  decision: 'corrections' | 'approve';
  source: string;
  remarks: string;
  revision?: number;
}

export type AdminCommerceSection = 'products' | 'inventory' | 'orders';

export interface AdminWorkspaceProps {
  overview: AdminOverview | null;
  application?: AdminApplication | null;
  onOpen: (id: string) => void;
  onDecide: (decision: AdminDecision) => Promise<void>;
  onBack: () => void;
  problem?: string;
  loading?: boolean;
  onSignOut?: () => void;
  commerce?: ReactNode;
  commerceSections?: readonly AdminCommerceSection[];
}

const numberFormat = new Intl.NumberFormat('en-IN');
const reviewTabs = [
  { id: 'applicant', label: 'Applicant' }, { id: 'submission', label: 'Submitted information' }, { id: 'verification', label: 'Verification & decision' },
] as const;
type ReviewTab = (typeof reviewTabs)[number]['id'];
const commerceNames: Record<AdminCommerceSection | 'store', string> = { products: 'Products', inventory: 'Inventory', orders: 'Orders', store: 'Store operations' };

function titleCase(value: string) {
  return value.trim().replace(/[_-]+/g, ' ').replace(/^\w/u, letter => letter.toUpperCase());
}

function statusBadge(value: string) {
  const normalized = value.toLowerCase().replace(/[- ]/g, '_');
  const tone = ['approved', 'verified', 'active'].includes(normalized) ? 'success'
    : ['rejected', 'failed', 'restricted', 'suspended'].includes(normalized) ? 'danger' : 'warning';
  return <span className="admin-status" data-tone={tone}>{titleCase(value) || 'Status unavailable'}</span>;
}

function useCompactReview() {
  const query = '(max-width: 47.99rem)';
  const [compact, setCompact] = useState(() => window.matchMedia?.(query)?.matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return compact;
}

function AdminNavigation({ menuOpen, onClose, onDismiss, onBack, application, overview, commerce, commercePanel, onCommerce }: {
  menuOpen: boolean; onClose: () => void; onDismiss: () => void; onBack: () => void; application?: AdminApplication | null; overview: AdminOverview | null;
  commerce: readonly (AdminCommerceSection | 'store')[];
  commercePanel?: AdminCommerceSection | 'store';
  onCommerce: (panel: AdminCommerceSection | 'store') => void;
}) {
  return <aside id="admin-sidebar" className="admin-sidebar" data-open={menuOpen || undefined} onBlur={event => {
    if (menuOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onClose();
  }}>
    <div className="admin-sidebar-head">
      <button className="admin-brand" type="button" onClick={() => { onClose(); onBack(); }} aria-label="Ayuzee Admin overview">
        <span><Leaf size={23} aria-hidden="true" /></span><strong>ayuzee<small>admin</small></strong>
      </button>
      <button className="admin-menu admin-menu-close" type="button" onClick={onDismiss} aria-label="Close administration navigation"><X size={21} aria-hidden="true" /></button>
    </div>
    <nav className="admin-navigation" aria-label="Administration">
      <div className="admin-nav-group"><h2>Workspace</h2>
        <button type="button" aria-current={!application && !commercePanel ? 'page' : undefined} onClick={() => { onClose(); onBack(); }}><LayoutGrid size={18} aria-hidden="true" />Overview</button>
        {!application && !commercePanel && overview && <a href="#admin-approvals" onClick={onClose}><Inbox size={18} aria-hidden="true" />Approval Centre</a>}
        {!application && !commercePanel && overview && <a href="#admin-attention" onClick={onClose}><CircleAlert size={18} aria-hidden="true" />Tasks & alerts</a>}
      </div>
      {!commercePanel && (application ? <div className="admin-nav-group admin-sidebar-review-link"><h2>People & healthcare</h2>
        <a href="#admin-verification" onClick={onClose}><ShieldCheck size={18} aria-hidden="true" />Practitioner credentialing</a>
      </div> : overview && <div className="admin-nav-group"><h2>People & healthcare</h2>
        <a href="#admin-approvals" onClick={onClose}><ClipboardCheck size={18} aria-hidden="true" />Practitioner reviews</a>
        <a href="#admin-activity" onClick={onClose}><CalendarDays size={18} aria-hidden="true" />Activity</a>
      </div>)}
      {commerce.length > 0 && <div className="admin-nav-group"><h2>Commerce</h2>{commerce.map(panel =>
        <button key={panel} type="button" aria-current={commercePanel === panel ? 'page' : undefined} onClick={() => { onClose(); onCommerce(panel); }}>
          <ShoppingBag size={18} aria-hidden="true" />{commerceNames[panel]}
        </button>)}</div>}
      <div className="admin-nav-group"><h2>Governance</h2><Link to="/workspaces" onClick={onClose}><ShieldCheck size={18} aria-hidden="true" />Your workspaces</Link></div>
    </nav>
  </aside>;
}

function Metrics({ overview }: { overview: AdminOverview }) {
  const metrics = [
    { title: 'Pending approvals', value: overview.pendingApprovals, Icon: ClipboardCheck },
    { title: 'Active practitioners', value: overview.activePractitioners, Icon: UsersRound },
    { title: 'Appointments today', value: overview.appointmentsToday, Icon: CalendarDays },
    { title: 'Open Store orders', value: overview.openStoreOrders, Icon: ShoppingBag },
  ];
  return <ul className="admin-metrics" role="list" aria-label="Operational metrics">
    {metrics.map(({ title, value, Icon }, index) => <li className="admin-card admin-metric" key={title}>
      <span className="admin-metric-icon" aria-hidden="true"><Icon size={21} /></span>
      {index === 0 ? <a href="#admin-approvals">{title}<ArrowRight size={15} aria-hidden="true" /></a> : <p>{title}</p>}
      {value === null ? <strong className="admin-metric-unavailable">Unavailable</strong> : <strong>{numberFormat.format(value)}</strong>}
    </li>)}
  </ul>;
}

function ApprovalInbox({ overview, onOpen }: { overview: AdminOverview; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const filters = [...new Set(overview.applications.map(application => application.status))];
  const term = query.trim().toLowerCase();
  const visible = overview.applications.filter(application =>
    (!kind || application.kind === kind) && (!status || application.status === status)
    && (!term || [application.name, application.id, titleCase(application.kind)].some(value => value.toLowerCase().includes(term))));

  return <section className="admin-card admin-inbox" id="admin-approvals" aria-labelledby="admin-inbox-title" tabIndex={-1}>
    <div className="admin-section-heading"><span className="admin-metric-icon" aria-hidden="true"><Inbox size={21} /></span><h2 id="admin-inbox-title">Approval inbox</h2></div>
    {overview.inbox.length > 0 && <div className="admin-inbox-categories" role="group" aria-label="Application type">
      <button type="button" aria-pressed={kind === ''} onClick={() => setKind('')}>All requests</button>
      {overview.inbox.map(item => <button key={item.kind} type="button" aria-pressed={kind === item.kind} onClick={() => setKind(kind === item.kind ? '' : item.kind)}>
        {item.label}<span>{numberFormat.format(item.count)}</span>
      </button>)}
    </div>}
    {overview.applications.length > 0 && <div className="admin-inbox-filters">
      <label className="admin-search"><Search size={17} aria-hidden="true" /><span className="visually-hidden">Search applications</span>
        <input type="search" value={query} placeholder="Search applications" onChange={event => setQuery(event.target.value)} />
      </label>
      {filters.length > 1 && <label><span className="visually-hidden">Filter by application status</span><select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">All statuses</option>{filters.map(value => <option key={value} value={value}>{titleCase(value)}</option>)}
      </select></label>}
    </div>}
    {visible.length > 0 ? <ul className="admin-simple-list" role="list" aria-label="Practitioner applications">
      {visible.map(item => <li className="admin-application-row" key={item.id}>
        <span className="admin-row-icon" aria-hidden="true"><UserRound size={17} /></span>
        <div><strong>{item.name}</strong><span>{titleCase(item.kind)}</span></div>{statusBadge(item.status)}
        <button className="admin-text-action" type="button" aria-label={`Review ${item.name}`} onClick={() => onOpen(item.id)}>Review <ChevronRight size={17} aria-hidden="true" /></button>
      </li>)}
    </ul> : <p className="admin-empty" role="status">{overview.applications.length ? 'No applications match these filters.' : 'No applications are available for review.'}</p>}
  </section>;
}

function Overview({ overview, onOpen }: { overview: AdminOverview; onOpen: (id: string) => void }) {
  const maximum = Math.max(1, ...overview.activity.map(item => item.count));
  return <>
    <header className="admin-page-title"><h1>Admin Command Centre</h1><p>Review practitioner requests and monitor operations.</p></header>
    <Metrics overview={overview} />
    <div className="admin-overview-grid">
      <ApprovalInbox overview={overview} onOpen={onOpen} />
      <section className="admin-card" id="admin-attention" aria-labelledby="admin-attention-title" tabIndex={-1}>
        <div className="admin-section-heading"><span className="admin-metric-icon" aria-hidden="true"><CircleAlert size={21} /></span><h2 id="admin-attention-title">Needs attention</h2></div>
        {overview.attention.length ? <ul className="admin-simple-list" role="list">{overview.attention.map(item => <li className="admin-attention-row" data-urgent={item.severity === 'urgent' || undefined} key={item.label}>
          <span>{item.label}</span><strong>{item.count === null ? 'Unavailable' : numberFormat.format(item.count)}</strong>
        </li>)}</ul> : <p className="admin-empty">No attention items are available.</p>}
      </section>
      <section className="admin-card" id="admin-activity" aria-labelledby="admin-activity-title" tabIndex={-1}>
        <div className="admin-section-heading"><span className="admin-metric-icon" aria-hidden="true"><CalendarDays size={21} /></span><h2 id="admin-activity-title">Operational activity</h2></div>
        {overview.activity.length ? <ul className="admin-activity" role="list">{overview.activity.map(item => <li key={item.label}>
          <div><span>{item.label}</span><strong>{numberFormat.format(item.count)}</strong></div><meter aria-label={item.label} min={0} max={maximum} value={item.count} />
        </li>)}</ul> : <p className="admin-empty">No activity figures are available.</p>}
      </section>
      <section className="admin-card" aria-labelledby="admin-quick-title">
        <div className="admin-section-heading"><span className="admin-metric-icon" aria-hidden="true"><LayoutGrid size={21} /></span><h2 id="admin-quick-title">Quick actions</h2></div>
        <div className="admin-quick"><a href="#admin-approvals"><ClipboardCheck size={20} aria-hidden="true" />Review applications <ChevronRight size={17} aria-hidden="true" /></a>
          <a href="#admin-attention"><CircleAlert size={20} aria-hidden="true" />View attention items <ChevronRight size={17} aria-hidden="true" /></a></div>
      </section>
    </div>
  </>;
}

function Decisions({ application, onDecide }: { application: AdminApplication; onDecide: (decision: AdminDecision) => Promise<void> }) {
  const [source, setSource] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState<AdminDecision['decision']>();
  const [error, setError] = useState('');
  const lock = useRef(false);
  const currentStatus = application.status.toLowerCase().replace(/[- ]/g, '_');
  const correctionsAllowed = currentStatus === 'submitted';
  const sourceValue = source.trim();
  const remarksValue = remarks.trim();
  const validRemarks = remarksValue.length >= 5 && remarksValue.length <= 800;
  const unfinished = application.checks.filter(check => !check.complete).length;

  async function submit(decision: AdminDecision['decision']) {
    if (lock.current || !validRemarks) return;
    if (decision === 'approve' ? !application.canApprove || !sourceValue : !correctionsAllowed) return;
    lock.current = true;
    setBusy(decision);
    setError('');
    try {
      await onDecide({ id: application.id, decision, source: sourceValue, remarks: remarksValue, ...(application.revision === undefined ? {} : { revision: application.revision }) });
      setSource('');
      setRemarks('');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The decision could not be saved. Try again.');
    } finally { lock.current = false; setBusy(undefined); }
  }

  return <div className="admin-verification-content">
    <h2>Verification checklist</h2>
    {application.checks.length ? <ul className="admin-checks" role="list">
      {application.checks.map(check => <li key={check.id} data-complete={check.complete || undefined}>
        {check.complete ? <CircleCheck size={18} aria-hidden="true" /> : <CircleAlert size={18} aria-hidden="true" />}
        <span>{check.label}</span><small>{check.complete ? 'Complete' : 'Pending'}</small>
      </li>)}
    </ul> : <p className="admin-empty">No verification checks are available.</p>}
    {currentStatus === 'action_required' && <p className="admin-review-block">Corrections recorded. A new decision requires an updated application.</p>}
    {(correctionsAllowed || application.canApprove) && <form className="admin-review-form" onSubmit={event => event.preventDefault()} aria-busy={!!busy}>
      <h3>Verification evidence</h3>
      <label>Verification source <small>{application.canApprove ? 'Required to approve' : 'Optional reference for this correction'}</small>
        <input name="source" maxLength={150} value={source} onChange={event => setSource(event.target.value)} disabled={!!busy} />
      </label>
      <label>Remarks <small>Explain the corrections in 5–800 characters.</small>
        <textarea name="remarks" rows={4} minLength={5} maxLength={800} value={remarks} onChange={event => setRemarks(event.target.value)} required disabled={!!busy} />
      </label>
      {!application.canApprove && <p className="admin-review-block">{unfinished ? `${numberFormat.format(unfinished)} ${unfinished === 1 ? 'check is' : 'checks are'} still pending. Approval is unavailable.` : 'Approval is unavailable for this application.'}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="admin-decision-actions">{correctionsAllowed && <button className="button button-secondary" type="button" value="corrections" onClick={() => void submit('corrections')} disabled={!!busy || !validRemarks}>
        {busy === 'corrections' ? 'Recording corrections…' : 'Record corrections'}
      </button>}<button className="button button-primary" type="button" value="approve" onClick={() => void submit('approve')} disabled={!!busy || !application.canApprove || !sourceValue || !validRemarks}>
        <BadgeCheck size={17} aria-hidden="true" />{busy === 'approve' ? 'Approving…' : 'Approve application'}
      </button></div>
    </form>}
  </div>;
}

function PractitionerReview({ application, onBack, onDecide }: {
  application: AdminApplication; onBack: () => void; onDecide: (decision: AdminDecision) => Promise<void>;
}) {
  const [active, setActive] = useState<ReviewTab>('applicant');
  const compact = useCompactReview();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionId = useId();
  const completed = application.checks.filter(check => check.complete).length;
  const medical = application.kind.toLowerCase().includes('doctor') || !!application.registrationType;
  const title = medical ? 'Medical registration' : 'Professional credentials';

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % reviewTabs.length; break;
      case 'ArrowLeft': next = (index + reviewTabs.length - 1) % reviewTabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = reviewTabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setActive(reviewTabs[next].id);
    tabs.current[next]?.focus();
  }

  function panel(id: ReviewTab) {
    return { role: compact ? 'tabpanel' : undefined, 'aria-labelledby': compact ? `${sectionId}-tab-${id}` : undefined,
      tabIndex: compact && active === id ? 0 : -1, hidden: compact && active !== id };
  }

  return <>
    <header className="admin-page-title admin-review-heading"><button className="admin-text-action" type="button" onClick={onBack}><ArrowLeft size={19} aria-hidden="true" />Back to overview</button>
      <h1>Practitioner review</h1><p>Review the submitted information and verification evidence.</p>
    </header>
    {compact && <div className="admin-review-tabs" role="tablist" aria-label="Review sections">
      {reviewTabs.map(({ id, label }, index) => <button key={id} type="button" role="tab" id={`${sectionId}-tab-${id}`}
        aria-controls={`admin-${id}`} aria-selected={active === id} tabIndex={active === id ? 0 : -1} ref={button => { tabs.current[index] = button; }}
        onClick={() => setActive(id)} onKeyDown={event => navigateTabs(event, index)}>{label}</button>)}
    </div>}
    <div className="admin-review-grid">
      <section className="admin-card admin-review-applicant" id="admin-applicant" {...panel('applicant')}>
        <div className="admin-applicant-profile"><span className="admin-applicant-avatar" aria-hidden="true"><UserRound size={29} /></span>
          <h2>{application.name}</h2><p>{titleCase(application.kind)}</p>{statusBadge(application.status)}</div>
        <dl className="admin-registration"><div><dt>Application reference</dt><dd>{application.id}</dd></div>
          {application.revision !== undefined && <div><dt>Submitted revision</dt><dd>{numberFormat.format(application.revision)}</dd></div>}
        </dl>
        {application.checks.length > 0 && <div className="admin-check-progress"><strong>{numberFormat.format(completed)} of {numberFormat.format(application.checks.length)} checks complete</strong>
          <progress max={application.checks.length} value={completed} aria-label="Verification checks complete" />
        </div>}
        {!compact && <nav className="admin-review-links" aria-label="Verification sections"><a href="#admin-submission"><FileText size={17} aria-hidden="true" />{title}</a>
          <a href="#admin-verification"><ShieldCheck size={17} aria-hidden="true" />Verification & decision</a></nav>}
      </section>
      <section className="admin-card admin-review-submission" id="admin-submission" {...panel('submission')}>
        <div className="admin-section-heading"><span className="admin-metric-icon" aria-hidden="true"><FileText size={21} /></span><h2>{title}</h2></div>
        <h3>Submitted information</h3>
        <dl className="admin-registration">
          <div><dt>{medical ? 'Registration authority' : 'Credential authority'}</dt><dd>{application.authority || 'Not provided'}</dd></div>
          <div><dt>{medical ? 'Registration type' : 'Credential type'}</dt><dd>{application.registrationType || 'Not provided'}</dd></div>
          <div><dt>Registry status</dt><dd>{application.registryStatus ? titleCase(application.registryStatus) : 'Unavailable'}</dd></div>
        </dl>
      </section>
      <section className="admin-card admin-review-verification" id="admin-verification" {...panel('verification')}><Decisions application={application} onDecide={onDecide} /></section>
    </div>
  </>;
}

export default function AdminWorkspace({ overview, application, onOpen, onDecide, onBack, problem, loading, onSignOut, commerce, commerceSections }: AdminWorkspaceProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [commercePanel, setCommercePanel] = useState<AdminCommerceSection | 'store'>();
  const menu = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const commerceMain = useRef<HTMLDivElement>(null);
  const navCommerce: readonly (AdminCommerceSection | 'store')[] = commerce ? commerceSections ?? ['store'] : [];
  const activeCommerce = commercePanel && navCommerce.includes(commercePanel) ? commercePanel : undefined;
  useEffect(() => {
    setMenuOpen(false);
    setCommercePanel(undefined);
    main.current?.focus({ preventScroll: true });
  }, [application?.id]);

  useEffect(() => {
    if (!activeCommerce || activeCommerce === 'store') return;
    const region = commerceMain.current;
    if (!region) return;
    const focusSection = () => {
      const target = region.querySelector<HTMLElement>(`#admin-commerce-${activeCommerce}`);
      if (!target) return false;
      target.focus();
      return true;
    };
    if (focusSection()) return;
    const observer = new window.MutationObserver(() => { if (focusSection()) observer.disconnect(); });
    observer.observe(region, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [activeCommerce]);

  useEffect(() => {
    if (!menuOpen) return;
    const media = window.matchMedia?.('(min-width: 61rem)');
    const dismiss = () => {
      if (!media?.matches) return;
      setMenuOpen(false);
      if (!document.activeElement?.closest('.admin-navigation')) {
        document.querySelector<HTMLButtonElement>('#admin-sidebar .admin-brand')?.focus({ preventScroll: true });
      }
    };
    media?.addEventListener?.('change', dismiss);
    document.querySelector<HTMLButtonElement>('#admin-sidebar .admin-menu-close')?.focus({ preventScroll: true });
    return () => media?.removeEventListener?.('change', dismiss);
  }, [menuOpen]);

  function dismissMenu() {
    setMenuOpen(false);
    menu.current?.focus({ preventScroll: true });
  }

  function back() {
    if (activeCommerce) {
      setCommercePanel(undefined);
      main.current?.focus();
    }
    onBack();
  }

  return <div className="admin-shell" onKeyDown={event => {
    if (event.key === 'Escape' && menuOpen) { event.preventDefault(); dismissMenu(); }
  }}>
    <AdminNavigation menuOpen={menuOpen} onClose={() => setMenuOpen(false)} onDismiss={dismissMenu} onBack={back}
      application={application} overview={overview} commerce={navCommerce} commercePanel={activeCommerce} onCommerce={panel => {
        if (panel === activeCommerce) {
          (commerceMain.current?.querySelector<HTMLElement>(`#admin-commerce-${panel}`) ?? main.current)?.focus();
        } else {
          setCommercePanel(panel);
          main.current?.focus();
        }
      }} />
    {menuOpen && <button type="button" className="admin-nav-backdrop" tabIndex={-1} aria-label="Dismiss navigation" onMouseDown={event => event.preventDefault()} onClick={dismissMenu} />}
    <div className="admin-rail">
      <header className="admin-toolbar">
        <button className="admin-menu" type="button" ref={menu} aria-controls="admin-sidebar" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close administration navigation' : 'Open administration navigation'} onClick={() => setMenuOpen(open => !open)}>
          {menuOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
        </button>
        <p className="admin-breadcrumb">Administration <span aria-hidden="true"><ChevronRight size={15} /></span> {activeCommerce ? commerceNames[activeCommerce] : application ? 'Practitioner review' : 'Overview'}</p>
        <div className="admin-toolbar-actions"><ThemeControl />{onSignOut && <details><summary aria-label="Administrator account"><UserRound size={20} aria-hidden="true" /><ChevronDown size={15} aria-hidden="true" /></summary>
          <div><button className="button button-secondary" type="button" onClick={onSignOut}>Sign out</button></div></details>}</div>
      </header>
      <main className="admin-main" id="main-content" tabIndex={-1} ref={main}>
        {problem && <p className="form-error" role="alert"><CircleAlert size={19} aria-hidden="true" />{problem}</p>}
        {activeCommerce ? <div className="admin-commerce" ref={commerceMain}>{commerce}</div>
          : application ? <PractitionerReview key={application.id} application={application} onBack={back} onDecide={onDecide} />
            : loading ? <div className="admin-card admin-loading" role="status"><h1>Loading administration workspace…</h1><span className="skeleton" aria-hidden="true" /></div>
            : overview ? <Overview overview={overview} onOpen={onOpen} />
              : <div className="admin-card"><h1>Admin Command Centre</h1>{!problem && <p className="admin-empty">Operational data is unavailable.</p>}</div>}
      </main>
    </div>
  </div>;
}
