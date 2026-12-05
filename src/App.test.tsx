// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { AuthState } from './auth/session';
import { entryRoles } from './auth/roles';
import type { PatientData } from './patient/types';
import type { PractitionerRole } from './practitioner/types';

let session: AuthState;
let publish: () => void;
const signIn = vi.hoisted(() => vi.fn());
const signOut = vi.hoisted(() => vi.fn());
const loadPatient = vi.hoisted(() => vi.fn());
const readDashboard = vi.hoisted(() => vi.fn());
const readSchedule = vi.hoisted(() => vi.fn());
const readNotices = vi.hoisted(() => vi.fn());
const readVisit = vi.hoisted(() => vi.fn());
vi.mock('./patient/data', () => ({ loadPatientPage: loadPatient, patientPageSize: 12 }));
vi.mock('./practitioner/data', async importOriginal => ({
  ...await importOriginal<typeof import('./practitioner/data')>(),
  readDashboard,
  readSchedule,
  readNotices,
  readVisit,
}));
vi.mock('./auth/supabase', () => ({
  auth: { signInWithPassword: signIn, signOut },
  runAuthMutation: (operation: () => Promise<unknown>) => operation(),
  authStore: {
    subscribe: (listener: () => void) => { publish = listener; return () => {}; },
    getSnapshot: () => session,
    refresh: vi.fn(async () => { publish(); }),
    beginSignOut: () => { session = { status: 'loading', operation: 'sign-out' }; publish(); },
    finishSignOut: (succeeded: boolean) => {
      session = succeeded ? { status: 'signed-out' } : { status: 'error', operation: 'sign-out' };
      publish();
    },
  },
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  Element.prototype.scrollIntoView = vi.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  session = { status: 'signed-out' };
  signIn.mockReset();
  signOut.mockReset();
  loadPatient.mockReset();
  readDashboard.mockReset().mockImplementation(async (role: PractitionerRole) => ({
    identity: { name: role === 'doctor' ? 'Test Doctor' : 'Test Therapist', verified: true },
    counts: { today: 0, completedToday: 0, patients: 0, completed: 0, active: 0 },
    earnings: null, next: null, schedule: [], queue: [], programmes: [],
  }));
  readSchedule.mockReset().mockResolvedValue([]);
  readNotices.mockReset().mockResolvedValue([]);
  readVisit.mockReset().mockResolvedValue(null);
  loadPatient.mockResolvedValue({
    profile: { name: 'Test Patient', patientReference: 'test-ref', dateOfBirth: null },
    overview: { counts: { upcoming: 0, completed: 0, prescriptions: 0, records: 0 }, next: null, journey: [], recentPrescriptions: [] },
  } satisfies PatientData);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.localStorage.removeItem('ayuzee-color-theme');
  delete document.documentElement.dataset.themePreference;
  delete document.documentElement.dataset.theme;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(path: string) {
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>));
  if (path !== '/') await act(async () => { await import('./auth/AccountRoutes'); });
}

function heading() {
  return host.querySelector('h1')?.textContent;
}

describe('normal V2 entry points', () => {
  it('shows the public care overview and a single six-role picker without unpublished data', async () => {
    await render('/');
    const sections = Array.from(host.querySelectorAll('main > section'));
    expect(sections.map(section => section.id)).toEqual([
      'home', 'about', 'ecosystem', 'features', 'how-it-works', 'explore-ayurveda',
      'ayuzee-store', 'impact', 'trust', 'coming-soon', 'sign-in', 'faq',
    ]);
    expect(host.querySelectorAll('#impact dt')).toHaveLength(0);
    expect(host.querySelector('#impact')?.textContent).toContain('Find a practitioner');
    expect([...host.querySelectorAll('a[href^="/login/"]')].map(link => link.getAttribute('href')))
      .toEqual(entryRoles.map(role => `/login/${role}`));
    expect(host.querySelectorAll('#sign-in a[href^="/login/"]')).toHaveLength(6);
    expect([...host.querySelectorAll('#benefits h3')].map(title => title.textContent)).toEqual(['For patients', 'For doctors']);
    expect(host.querySelector('#benefits a, #benefits button')).toBeNull();

    expect(host.querySelector('#patient-review')).toBeNull();
    expect(host.querySelector('main blockquote')).toBeNull();
    expect(host.querySelector('button[aria-label="Next review"]')).toBeNull();
  });

  it('dismisses mobile navigation with Escape and moves focus to the chosen section', async () => {
    await render('/');
    const menu = host.querySelector<HTMLButtonElement>('button[aria-controls="public-navigation"]')!;
    const about = host.querySelector<HTMLAnchorElement>('nav a[href="/#about"]')!;
    act(() => menu.click());
    expect(menu.getAttribute('aria-expanded')).toBe('true');

    act(() => {
      about.focus();
      about.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menu);

    act(() => menu.click());
    await act(async () => about.click());
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(about.getAttribute('aria-current')).toBe('location');
    expect(document.activeElement).toBe(host.querySelector('#about'));

    const ecosystemLink = host.querySelector<HTMLAnchorElement>('#about a[href="/#ecosystem"]')!;
    await act(async () => ecosystemLink.click());
    expect(document.activeElement).toBe(host.querySelector('#ecosystem'));
    expect(host.querySelector('nav a[href="/#ecosystem"]')?.getAttribute('aria-current')).toBe('location');
  });

  it('updates the ecosystem description and care journey without leaving the page', async () => {
    await render('/');
    const doctors = host.querySelector<HTMLButtonElement>('#ecosystem button[data-role="doctor"]')!;
    act(() => doctors.click());
    expect(doctors.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('#ecosystem-role-description')?.textContent).toContain('assigned consultations');

    const tabs = host.querySelectorAll<HTMLButtonElement>('#how-it-works [role="tab"]');
    act(() => tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector(`#${tabs[1].getAttribute('aria-controls')}`)?.hasAttribute('hidden')).toBe(false);
  });

  it('opens the dedicated sign-in from the homepage role picker', async () => {
    await render('/');
    await act(async () => host.querySelector<HTMLAnchorElement>('#sign-in a[href="/login/doctor"]')?.click());
    await act(async () => { await import('./auth/AccountRoutes'); });
    expect(heading()).toBe('Doctor sign-in');
    expect(host.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
  });

  it('closes the disclosure and follows the visible navigation controls when the viewport changes', async () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', vi.fn((query: string) => query.startsWith('(min-width:') ? media : { matches: false }));
    await render('/');
    const menu = host.querySelector<HTMLButtonElement>('button[aria-controls="public-navigation"]')!;
    const about = host.querySelector<HTMLAnchorElement>('nav a[href="/#about"]')!;
    act(() => { menu.focus(); menu.click(); });
    expect(menu.getAttribute('aria-expanded')).toBe('true');

    const resize = (matches: boolean) => act(() => {
      media.matches = matches;
      media.dispatchEvent(Object.assign(new Event('change'), { matches }));
    });
    resize(true);
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(about);

    act(() => about.blur());
    expect(document.activeElement).toBe(document.body);
    resize(false);
    expect(document.activeElement).toBe(menu);
  });

  it('shows the current theme icon and toggles without replacing the sign-in form', async () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', vi.fn(() => media));
    await render('/login/doctor');
    const form = host.querySelector('form');
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-label="Dark mode"]')!;
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.querySelector('.lucide-sun')).not.toBeNull();
    act(() => {
      media.matches = true;
      media.dispatchEvent(new Event('change'));
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.querySelector('.lucide-moon')).not.toBeNull();

    act(() => toggle.click());
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(toggle.querySelector('.lucide-sun')).not.toBeNull();
    expect(window.localStorage.getItem('ayuzee-color-theme')).toBe('light');

    act(() => toggle.click());
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(toggle.querySelector('.lucide-moon')).not.toBeNull();
    expect(window.localStorage.getItem('ayuzee-color-theme')).toBe('dark');
    expect(host.querySelector('form')).toBe(form);
  });

  it('closes mobile navigation when the theme toggle receives focus', async () => {
    await render('/');
    const menu = host.querySelector<HTMLButtonElement>('button[aria-controls="public-navigation"]')!;
    const theme = host.querySelector<HTMLButtonElement>('button[aria-label="Dark mode"]')!;
    act(() => menu.click());
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    act(() => theme.focus());
    expect(menu.getAttribute('aria-expanded')).toBe('false');

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    act(() => { theme.dispatchEvent(escape); });
    expect(escape.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(theme);
  });

  it('redirects a signed-out doctor workspace route to sign-in', async () => {
    await render('/workspace/doctor');
    expect(heading()).toBe('Doctor sign-in');
  });

  it('denies a patient on a direct doctor workspace route', async () => {
    session = { status: 'ready', account: { userId: 'fixture-id', roles: ['patient'] } };
    await render('/workspace/doctor');
    expect(heading()).toBe('This workspace is unavailable to your account');
    expect(host.querySelector('nav[aria-label="Doctor navigation"]')).toBeNull();
    expect(readDashboard).not.toHaveBeenCalled();
  });

  it('opens the therapist dashboard with its own navigation and session schedule', async () => {
    session = { status: 'ready', account: { userId: 'test-therapist-id', roles: ['therapist'] } };
    await render('/login/therapist');
    expect(heading()).toBe('Welcome, Test Therapist');
    expect(readDashboard).toHaveBeenCalledWith('therapist', expect.any(AbortSignal));
    expect(host.querySelector('.site-header, .site-footer')).toBeNull();
    expect(host.querySelectorAll('.practitioner-metric')).toHaveLength(4);
    expect(host.querySelector('nav[aria-label="Doctor navigation"]')).toBeNull();
    const schedule = host.querySelector<HTMLAnchorElement>('nav[aria-label="Therapist navigation"] a[href="/workspace/therapist/sessions"]')!;
    await act(async () => schedule.click());
    expect(readSchedule).toHaveBeenCalledWith('therapist', expect.any(AbortSignal));
    expect(host.textContent).toContain('Your assigned visits will appear here.');
  });

  it('guards a therapist session deep link from an account with doctor access only', async () => {
    session = { status: 'ready', account: { userId: 'test-doctor-id', roles: ['doctor'] } };
    await render('/workspace/therapist/sessions/00000000-0000-4000-8000-000000000002');
    expect(heading()).toBe('This workspace is unavailable to your account');
    expect(readDashboard).not.toHaveBeenCalled();
    expect(readVisit).not.toHaveBeenCalled();
  });

  it('shows profile verification status without presenting hidden data as zero', async () => {
    session = { status: 'ready', account: { userId: 'unverified-therapist', roles: ['therapist'] } };
    readDashboard.mockResolvedValue({
      identity: { name: 'New Therapist', verified: false },
      counts: { today: 0, completedToday: 0, patients: 0, completed: 0, active: 0 },
      earnings: null, next: null, schedule: [], queue: [], programmes: [],
    });
    await render('/login/therapist');
    expect(heading()).toBe('Welcome, New Therapist');
    expect(host.textContent).toContain('Practitioner verification required');
    expect(host.querySelector('.practitioner-dashboard-metrics')).toBeNull();
  });

  it('opens an assigned consultation from the doctor dashboard in review mode', async () => {
    const visit = {
      id: '00000000-0000-4000-8000-000000000003',
      patient: 'Assigned Preview Patient', service: 'Consultation',
      startsAt: '2030-11-19T04:00:00Z', endsAt: '2030-11-19T04:30:00Z',
      status: 'confirmed',
    };
    session = { status: 'ready', account: { userId: 'test-doctor-id', roles: ['doctor'] } };
    readDashboard.mockResolvedValue({
      identity: { name: 'Test Doctor', verified: true },
      counts: { today: 1, completedToday: 0, patients: 0, completed: 0, active: 0 },
      earnings: null, next: visit, schedule: [visit], queue: [], programmes: [],
    });
    readVisit.mockResolvedValue({
      visit, verified: true, revision: 0,
      context: [{ label: 'Consultation reason', value: 'Recorded intake' }], fields: {},
    });

    await render('/login/doctor');
    const next = host.querySelector<HTMLAnchorElement>('.practitioner-next-visit a')!;
    await act(async () => next.click());
    expect(heading()).toBe('Clinical consultation workspace');
    expect(readVisit).toHaveBeenCalledWith('doctor', visit.id, expect.any(AbortSignal));
    expect(host.textContent).toContain('Recorded intake');
    expect(host.querySelector('.clinical-document form')).toBeNull();
  });

  it('opens the account-specific patient overview directly from sign-in', async () => {
    session = { status: 'ready', account: { userId: 'patient-id', roles: ['patient'] } };
    await render('/login/patient');
    expect(heading()).toBe('Welcome back, Test');
    expect(loadPatient).toHaveBeenCalledWith('overview', 'patient-id', expect.any(AbortSignal), expect.any(Object));
    expect(host.querySelectorAll('.patient-overview-metrics li')).toHaveLength(4);
    expect(host.textContent).toContain('No upcoming appointments');
    expect(host.querySelector('.site-header, .site-footer')).toBeNull();
    expect(host.querySelector('nav a[href="/workspaces"]')).toBeNull();

    const doctorLink = host.querySelector<HTMLAnchorElement>('.patient-nav a[href="/workspace/patient/doctors"]')!;
    await act(async () => doctorLink.click());
    expect(heading()).toBe('Find a doctor');
    expect(loadPatient).toHaveBeenCalledWith('doctors', 'patient-id', expect.any(AbortSignal), expect.any(Object));
  });

  it('cancels the old patient request and clears content on identity change', async () => {
    let finishOld: (value: PatientData) => void = () => {};
    loadPatient.mockImplementationOnce(() => new Promise<PatientData>(resolve => { finishOld = resolve; }));
    session = { status: 'ready', account: { userId: 'old-patient', roles: ['patient'] } };
    await render('/workspace/patient');
    const firstSignal: AbortSignal = loadPatient.mock.calls[0][2];

    await act(async () => {
      session = { status: 'ready', account: { userId: 'new-patient', roles: ['doctor', 'patient'] } };
      publish();
      finishOld({ profile: { name: 'Previous Patient', patientReference: 'old-ref', dateOfBirth: null } });
    });

    expect(firstSignal.aborted).toBe(true);
    expect(heading()).toBe('Welcome back, Test');
    expect(host.textContent).not.toContain('Previous Patient');
    expect(host.querySelector('nav a[href="/workspaces"]')).not.toBeNull();
  });

  it('guards a patient deep link against a mismatched role', async () => {
    session = { status: 'ready', account: { userId: 'doctor-id', roles: ['doctor'] } };
    await render('/workspace/patient/prescriptions');
    expect(heading()).toBe('This workspace is unavailable to your account');
    expect(loadPatient).not.toHaveBeenCalled();
  });

  it('links populated dashboard cards to the corresponding visit records', async () => {
    const appointmentId = '00000000-0000-4000-8000-000000000031';
    const profile = { name: 'Sample Patient', patientReference: 'sample-ref', dateOfBirth: null };
    const prescription = { id: 'rx-sample', appointmentId, issuedAt: '2026-11-24T09:00:00Z', reference: 'RX-SAMPLE' };
    session = { status: 'ready', account: { userId: 'patient-id', roles: ['patient'] } };
    loadPatient.mockResolvedValueOnce({
      profile,
      overview: {
        counts: { upcoming: 1, completed: 2, prescriptions: 1, records: 3 },
        next: {
          id: appointmentId, reference: 'sample-visit', doctor: 'Demo Practitioner', service: 'Consultation',
          clinic: 'Demo clinic', startsAt: '2026-12-08T05:00:00Z', status: 'confirmed', timezone: 'Asia/Kolkata',
        },
        journey: [{ id: 'sample-event', appointmentId, title: 'Prescription issued', description: 'Sample visit', date: prescription.issuedAt }],
        recentPrescriptions: [prescription],
      },
    } satisfies PatientData);
    loadPatient.mockResolvedValueOnce({ profile, prescriptions: [prescription] } satisfies PatientData);

    await render('/workspace/patient');
    expect([...host.querySelectorAll('.patient-metric-count')].map(element => element.textContent)).toEqual(['1', '2', '1', '3']);
    expect(host.querySelector(`.patient-next-visit a[href="/workspace/patient/appointments?visit=${appointmentId}"]`)).not.toBeNull();
    const recent = host.querySelector<HTMLAnchorElement>(`.patient-recent-rx-list a[href="/workspace/patient/prescriptions?visit=${appointmentId}"]`)!;
    await act(async () => recent.click());
    expect(loadPatient).toHaveBeenLastCalledWith('prescriptions', 'patient-id', expect.any(AbortSignal), expect.objectContaining({ selectedId: appointmentId }));
    expect(host.querySelector('.patient-record-actions button')?.textContent?.trim()).toBe('Download text');
  });

  it('takes a mismatched entry to the actual granted workspaces', async () => {
    session = { status: 'ready', account: { userId: 'fixture-id', roles: ['patient'] } };
    await render('/login/doctor');
    expect(heading()).toBe('Your workspaces');
    expect(host.querySelector('main a[href="/workspace/patient"]')).not.toBeNull();
    expect(host.querySelector('main a[href="/workspace/doctor"]')).toBeNull();
    expect(host.textContent).toContain('doesn’t have access to the doctor portal');
  });

  it('renders a granted doctor workspace and removes it on failed validation', async () => {
    session = { status: 'ready', account: { userId: 'fixture-id', roles: ['doctor', 'patient'] } };
    await render('/login/doctor');
    expect(heading()).toBe('Welcome, Test Doctor');
    expect(host.querySelector('nav[aria-label="Doctor navigation"] a[aria-current="page"]')?.getAttribute('href')).toBe('/workspace/doctor');
    expect(host.querySelectorAll('.practitioner-metric')).toHaveLength(4);
    expect(host.textContent).toContain('No upcoming consultations');
    const requestSignal = readDashboard.mock.calls[0][1] as AbortSignal;
    act(() => {
      session = { status: 'error' };
      publish();
    });
    expect(heading()).toBe('Couldn’t verify access');
    expect(host.querySelector('nav[aria-label="Doctor navigation"]')).toBeNull();
    expect(requestSignal.aborted).toBe(true);
  });

  it('shows a layout skeleton and a status while verifying access', async () => {
    session = { status: 'loading' };
    await render('/workspace/doctor');
    expect(host.querySelector('.account-loading')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Verifying your sign-in…');
    expect(host.querySelector('main a, main input')).toBeNull();
  });

  it('hides workspace navigation during sign-out and offers a sign-out retry on failure', async () => {
    session = { status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } };
    let completeSignOut: (result: { error: Error }) => void = () => {};
    signOut.mockImplementationOnce(() => new Promise(resolve => { completeSignOut = resolve; }));
    await render('/workspace/doctor');

    act(() => host.querySelector<HTMLButtonElement>('.sign-out button')?.click());
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Signing out…');
    expect(host.querySelector('nav[aria-label="Doctor navigation"]')).toBeNull();

    await act(async () => { completeSignOut({ error: new Error('Network error') }); });
    expect(heading()).toBe('Couldn’t sign out');
    expect(host.querySelector('.sign-out button')?.textContent).toBe('Sign out');
  });

  it('updates the account connection message without removing the sign-in form', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    await render('/login/patient');
    const email = host.querySelector('#email');
    act(() => {
      online.mockReturnValue(false);
      window.dispatchEvent(new Event('offline'));
    });
    expect(host.querySelector('.connection-status')?.textContent).toContain('You’re offline');
    expect(host.querySelector('#email')).toBe(email);

    act(() => {
      online.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
    });
    expect(host.querySelector('.connection-status')?.textContent).toBe('');
  });

  it('keeps administrator workspaces out of the public workspace chooser', async () => {
    session = { status: 'ready', account: { userId: 'fixture-id', roles: ['patient', 'admin', 'orders_admin'] } };
    await render('/workspace/admin');
    expect(heading()).toBe('Your workspaces');
    expect(host.querySelector('a[href="/workspace/patient"]')).not.toBeNull();
    expect(host.querySelector('a[href="/workspace/admin"]')).toBeNull();
    expect(host.querySelector('a[href="/workspace/orders_admin"]')).toBeNull();
  });
});
