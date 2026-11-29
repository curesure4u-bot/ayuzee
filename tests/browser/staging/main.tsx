import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ArrowRight, BookOpen, ClipboardList, Heart, MessageCircle, ShoppingBag, UserRound, Wallet } from 'lucide-react';
import ComingSoon from "@/components/common/ComingSoon";
import AccountAuth from '@/features/accounts/AccountAuth';
import AccountHome from '@/features/accounts/AccountHome';
import AccountPicker from '@/features/accounts/AccountPicker';
import EmailCallback from '@/features/accounts/EmailCallback';
import PasswordRecovery from '@/features/accounts/PasswordRecovery';
import { accountEntryPath, accountTypes } from '@/features/accounts/model';
import { accountRoles, roleLabels, workspacePath, isAccountRole } from '@/features/access/roles';
import { features, isFeatureId, mayViewFeature, roleFeatures, type FeatureId } from '@/features/access/policy';
import { identityFromAccount } from '@/features/access/accountIdentity';
import { WorkspaceGuard } from '@/features/access/Workspace';
import { DoctorDirectory } from '@/features/professionals/DoctorDirectory';
import { CommunityPortal } from '@/features/community/CommunityPortal';
import { queryClient } from '@/lib/queryClient';
import herbs from '@/assets/herbs-flatlay.jpg';
import { chooseStagingRole, restoreStagingAccount, useAccountSession } from '../accounts/accountService.fixture';
import { profiles, source as directory } from '../directory/reviewSource';
import { createReviewSource, reviewViewers, seedCommunity } from '../community/reviewSource';
import { CommerceReview } from '../commerce/CommerceReview';
import { FoundationReview } from '../foundation/FoundationReview';
import '@/index.css';
import './staging.css';

const ReceptionReview = lazy(() => import('./ReceptionReview'));

const navigation = [
  { label: 'HMS', to: '/hms/reception', icon: ClipboardList },
  { label: 'Find care', to: '/doctors', icon: Heart },
  { label: 'Community', to: '/feed', icon: MessageCircle },
  { label: 'Shop', to: '/shop', icon: ShoppingBag },
  { label: 'Learning', to: '/learning', icon: BookOpen },
  { label: 'Wallet', to: '/wallet', icon: Wallet },
] as const;
const learningTabs = [
  ['courses', 'My courses'], ['quiz', 'Daily quiz'], ['library', 'Library'], ['rewards', 'Rewards'],
  ['course-author', 'Course authoring'], ['course-review', 'Course review'],
] as const;
const shopTabs = [
  ['/shop', 'Catalog'], ['/cart', 'Cart'], ['/checkout/orders', 'Orders'], ['/payment-review', 'Payments'],
  ['/shop/fulfilment', 'Fulfilment'], ['/shop/track', 'Tracking'], ['/shop/refunds', 'Refund operations'], ['/shop/resolution', 'Cancellation and refunds'],
] as const;

function Shell() {
  const { pathname } = useLocation();
  const session = useAccountSession();
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return <>
    <header className="staging-header">
      <div className="staging-bar">
        <Link className="staging-brand" to="/"><img src="/favicon.svg" width="36" height="36" alt="" />Ayuzee</Link>
        <nav aria-label="Main navigation">
          {navigation.map(({ label, to }) => <NavLink key={to} to={to}>{label}</NavLink>)}
        </nav>
        <Link className="staging-account" to={session.session ? '/account' : '/auth?mode=login'}>
          <UserRound size={18} aria-hidden="true" />{session.session ? 'My account' : 'Sign in'}
        </Link>
      </div>
      <div className="staging-tools">
        <span>Local staging · Sample data</span>
        <label>Test workspace
          <select value="" onChange={event => {
            if (!isAccountRole(event.target.value)) return;
            chooseStagingRole(event.target.value);
            navigate(workspacePath(event.target.value));
          }}>
            <option value="" disabled>Choose a role</option>
            {accountRoles.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}
          </select>
        </label>
      </div>
    </header>
    {/^\/(?:shop|cart|checkout|payment-review)(?:\/|$)/.test(pathname) ? <Shop /> : <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/hms" element={<Navigate to="/hms/reception" replace />} />
      <Route path="/hms/reception" element={<Suspense fallback={<p role="status" className="staging-content">Loading reception…</p>}><ReceptionReview /></Suspense>} />
      {accountTypes.map(type => <Route key={type} path={accountEntryPath(type)} element={<><AccountAuth key={type} initialRole={type} /><AccountLinks /></>} />)}
      <Route path="/login" element={<AccountPicker />} />
      <Route path="/account" element={<AccountHome />} />
      <Route path="/auth/callback" element={<EmailCallback />} />
      <Route path="/reset-password" element={<PasswordRecovery />} />
      <Route path="/account/profile" element={<FoundationReview view="profile" />} />
      <Route path="/account/security" element={<FoundationReview view="security" />} />
      <Route path="/workspace/:role/:feature?" element={<WorkspacePage />} />
      <Route path="/doctors" element={<DoctorDirectory source={directory} review />} />
      <Route path="/doctors/:id" element={<DoctorProfile />} />
      <Route path="/community/*" element={<Navigate to="/feed" replace />} />
      <Route path="/feed/:id?" element={<Feed />} />
      <Route path="/wallet/:section?" element={<WalletPage />} />
      <Route path="/learning/:section?" element={<LearningPage />} />
      <Route path="/about-us" element={<Information title="About Ayuzee">Ayuzee connects people with AYUSH care, community and learning.<Link to="/doctors">Explore the doctor directory</Link></Information>} />
      <Route path="/coming-soon" element={<ComingSoon />} />
      <Route path="/contact" element={<Information title="Help and contact">Use the local preview to review your account, access and care journeys.<Link to="/account">Go to your account</Link></Information>} />
      <Route path="/guides" element={<Information title="Help and guides"><Link to="/doctors">Find a doctor</Link><Link to="/feed">Explore the community</Link><Link to="/learning">Browse learning</Link></Information>} />
      <Route path="*" element={<Information title="Page unavailable"><Link to="/">Return to Ayuzee</Link></Information>} />
    </Routes>}
    <footer className="staging-footer"><Link to="/">Ayuzee</Link><Link to="/about-us">About</Link><Link to="/guides">Help</Link><Link to="/contact">Contact</Link><Link to="/coming-soon">Coming Soon</Link></footer>
  </>;
}

function Home() {
  return <main>
    <section className="staging-hero">
      <div className="staging-hero-inner">
        <div>
          <h1>Find trusted AYUSH care for every health goal.</h1>
          <p>Explore practitioners, learn at your own pace, or connect with the Ayuzee community.</p>
          <div className="staging-actions"><Link className="staging-primary" to="/doctors">Find a doctor <ArrowRight size={18} /></Link><Link className="staging-secondary" to="/auth?mode=signup">Create an account</Link></div>
        </div>
        <img src={herbs} alt="Medicinal herbs and spices" width="1200" height="900" />
      </div>
    </section>
    <section className="staging-content">
      <h2>Explore Ayuzee</h2>
      <div className="staging-grid">
        {navigation.map(({ label, to, icon: Icon }) => <Link key={to} to={to}><Icon size={25} aria-hidden="true" />{label}<ArrowRight size={18} aria-hidden="true" /></Link>)}
      </div>
    </section>
  </main>;
}

function AccountLinks() {
  return <nav className="staging-tabs" aria-label="Sample account emails">
    <Link to="/auth/callback?code=signup">Open sample confirmation email</Link>
    <Link to="/reset-password?code=recovery">Open sample password reset email</Link>
  </nav>;
}

function Information({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="staging-content staging-information"><h1>{title}</h1>{children}</main>;
}

function DoctorProfile() {
  const { id } = useParams();
  const doctor = profiles.find(profile => profile.id === id);
  if (!doctor) return <Information title="Doctor profile unavailable"><Link to="/doctors">Back to the directory</Link></Information>;
  return <Information title={doctor.name}>
    <p>{doctor.specialization} · {doctor.city}</p>
    <p>{doctor.clinic} · {doctor.languages.join(', ')}</p>
    <p>Consultation options: {[doctor.video && 'Video', doctor.inClinic && 'In clinic'].filter(Boolean).join(', ')}</p>
    <Link to="/doctors">Back to the directory</Link>
  </Information>;
}

function Feed() {
  const session = useAccountSession();
  const [params] = useSearchParams();
  const workspace = params.get('workspace') ?? (session.account?.roles.includes('doctor') ? 'doctor' : 'patient');
  const viewer = reviewViewers[workspace] ?? reviewViewers.patient;
  const key = 'ayuzee-community-review-v1';
  const [state] = useState(() => {
    try { const saved = localStorage.getItem(key); if (saved) return JSON.parse(saved) as ReturnType<typeof seedCommunity>; } catch { /* Use the sample records. */ }
    return seedCommunity();
  });
  const source = useMemo(() => createReviewSource(viewer, { state, persist: value => localStorage.setItem(key, JSON.stringify(value)) }), [state, viewer]);
  return <>
    <nav className="staging-tabs" aria-label="Community workspace">
      <Link to="/feed?workspace=patient">Patient</Link><Link to="/feed?workspace=doctor">Doctor</Link><Link to="/feed?workspace=content_admin">Moderator</Link>
    </nav>
    <CommunityPortal key={viewer.id} source={source} contextKey={viewer.id} review />
  </>;
}

function Shop() {
  return <><nav className="staging-tabs" aria-label="Commerce navigation">
    {shopTabs.map(([to, name]) => <NavLink key={to} to={to} end>{name}</NavLink>)}
  </nav><CommerceReview /></>;
}

function LearningPage() {
  const { section } = useParams();
  if (!section) return <Navigate to="/learning/courses" replace />;
  if (!learningTabs.some(([value]) => value === section)) return <Navigate to="/learning/courses" replace />;
  return <><nav className="staging-tabs" aria-label="Learning navigation">
    {learningTabs.map(([to, name]) => <NavLink key={to} to={'/learning/' + to}>{name}</NavLink>)}
  </nav><FoundationReview view={section === 'quiz' ? 'learning' : section} /></>;
}

function WalletPage() {
  const { section } = useParams();
  return <><nav className="staging-tabs" aria-label="Wallet navigation">
    <NavLink to="/wallet" end>Balance</NavLink><NavLink to="/wallet/payouts">Payouts</NavLink><NavLink to="/wallet/review">Finance review</NavLink>
  </nav><FoundationReview view={section === 'payouts' ? 'payouts' : section === 'review' ? 'finance' : 'wallet'} /></>;
}

const connectedFeatures: Partial<Record<FeatureId, string>> = {
  'account.profile': '/account/profile', 'account.wallet': '/wallet', 'account.learning': '/learning', 'student.learning': '/learning',
  'student.community': '/feed', 'manufacturer.catalog': '/shop/manage?workspace=manufacturer',
  'admin.products': '/shop/manage?workspace=product_admin', 'admin.content': '/feed?workspace=content_admin',
  'admin.orders': '/shop/fulfilment',
};
function WorkspacePage() {
  const { role, feature } = useParams();
  const state = useAccountSession();
  const identity = identityFromAccount(state);
  const destination = isFeatureId(feature) && mayViewFeature(identity, role, feature) ? connectedFeatures[feature] : undefined;
  return <WorkspaceGuard role={role} feature={feature}>
    {destination ? <Navigate to={destination} replace /> : isAccountRole(role) && <main className="staging-content">
      <h1>{isFeatureId(feature) ? features[feature].title : roleLabels[role] + ' workspace'}</h1>
      {isFeatureId(feature) ? <p>{features[feature].description} This workflow is pending implementation.</p> :
        <div className="staging-grid">
          {roleFeatures[role].filter(item => item in connectedFeatures || item === 'admin.doctors').map(item =>
            <Link key={item} to={item === 'admin.doctors' ? '/workspace/' + role + '/' + item : connectedFeatures[item]!}>{features[item].title}<ArrowRight size={18} /></Link>)}
        </div>}
      {feature === 'admin.doctors' && <FoundationReview view="review" />}
      <Link className="staging-account" to="/account">Account and sign out</Link>
    </main>}
  </WorkspaceGuard>;
}

restoreStagingAccount();

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}><BrowserRouter><Shell /></BrowserRouter></QueryClientProvider>,
);
