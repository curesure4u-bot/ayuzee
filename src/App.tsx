import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUpRight, Leaf, Menu, ShoppingBag, X } from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation, useMatch } from 'react-router-dom';
import Home from './home/Home';
import { AccountLoading } from './ui/AccountLoading';
import { ThemeControl } from './ui/ThemeControl';

const AccountRoute = lazy(() => import('./auth/AccountRoutes'));
const StoreRoute = lazy(() => import('./store/StoreApp'));
// Keep the disclosure breakpoint aligned with the desktop header in styles.css.
const desktopNavigation = '(min-width: 62rem)';

const sections = [
  { id: 'about', name: 'About' },
  { id: 'ecosystem', name: 'Our ecosystem' },
  { id: 'features', name: 'Features' },
  { id: 'how-it-works', name: 'How it works' },
  { id: 'impact', name: 'Our impact' },
];

const footerLinks = [
  { name: 'Discover', links: sections.slice(0, 2) },
  { name: 'Healthcare', links: [{ id: 'benefits', name: 'Patients and doctors' }, { id: 'explore-ayurveda', name: 'Explore Ayurveda' }] },
  { name: 'Support', links: [{ id: 'faq', name: 'Frequently asked questions' }, { id: 'sign-in', name: 'Sign in' }] },
];

function RoutePosition() {
  const { pathname, hash, key, state } = useLocation();
  const previousPath = useRef(pathname);
  useEffect(() => {
    const fromHome = previousPath.current === '/';
    const changedPage = previousPath.current !== pathname;
    previousPath.current = pathname;

    if (hash && (pathname === '/' || hash === '#main-content')) {
      const section = document.getElementById(hash.slice(1));
      if (section) {
        const canAnimate = fromHome && section.id !== 'main-content'
          && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
        section.scrollIntoView({ behavior: canAnimate ? 'smooth' : 'auto' });
        section.focus({ preventScroll: true });
        return;
      }
    }

    if (!changedPage && pathname === '/store/products') return;
    const storeScroll = pathname.startsWith('/store') && typeof state?.storeCartScrollY === 'number'
      ? state.storeCartScrollY : 0;
    if (changedPage && Number.isInteger(storeScroll) && storeScroll > 0 && storeScroll <= 999999) {
      const main = document.getElementById('main-content');
      main?.focus({ preventScroll: true });
      // A catalogue can still be loading when the return link changes routes.
      function restore() {
        if (document.documentElement.scrollHeight - window.innerHeight < storeScroll) return;
        window.scrollTo({ top: storeScroll, behavior: 'instant' });
        stop();
      }
      const observer = main && typeof ResizeObserver === 'function' ? new ResizeObserver(restore) : undefined;
      if (main) observer?.observe(main);
      const deadline = window.setTimeout(() => {
        window.scrollTo({ top: storeScroll, behavior: 'instant' });
        stop();
      }, 2500);
      function stop() {
        observer?.disconnect();
        window.clearTimeout(deadline);
        window.removeEventListener('pointerdown', stop);
        window.removeEventListener('wheel', stop);
        window.removeEventListener('keydown', stop);
      }
      window.addEventListener('pointerdown', stop, { passive: true });
      window.addEventListener('wheel', stop, { passive: true });
      window.addEventListener('keydown', stop);
      restore();
      return stop;
    }
    window.scrollTo(0, 0);
    if (changedPage) document.getElementById('main-content')?.focus();
  }, [pathname, hash, key, state]);
  return null;
}

function Brand() {
  return <Link className="brand" to="/" aria-label="Ayuzee home">
    <span className="brand-symbol"><Leaf size={20} aria-hidden="true" /></span>
    <span>ayuzee<span className="brand-dot">.</span></span>
  </Link>;
}

function SiteHeader() {
  const { pathname, hash, key } = useLocation();
  const isHome = pathname === '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => { setMenuOpen(false); }, [pathname, key]);
  useEffect(() => {
    if (!isHome) return;
    const observed = [...sections].reverse().map(({ id }) => document.getElementById(id));
    let frame = 0;
    function updateSection() {
      const activationLine = Math.max(header.current?.getBoundingClientRect().bottom ?? 0, window.innerHeight * .25);
      const current = observed.find(section => section && section.getBoundingClientRect().top <= activationLine);
      setActiveSection(window.scrollY > 0 ? current?.id ?? '' : '');
      setScrolled(window.scrollY > 12);
    }
    function onScroll() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updateSection);
    }
    setActiveSection(sections.find(({ id }) => `#${id}` === hash)?.id ?? '');
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isHome, hash]);
  useEffect(() => {
    const inner = header.current?.querySelector('.header-inner');
    if (!inner) return;
    const root = document.documentElement.style;
    function updateClearance() {
      const height = inner?.getBoundingClientRect().height;
      if (height) root.setProperty('--header-block-size', `${Math.ceil(height)}px`);
    }
    updateClearance();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateClearance) : undefined;
    observer?.observe(inner);
    if (!observer) window.addEventListener('resize', updateClearance);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateClearance);
      root.removeProperty('--header-block-size');
    };
  }, []);
  useEffect(() => {
    if (!isHome) return;
    const desktop = window.matchMedia?.(desktopNavigation);
    let lastNavigationFocus: Element | null = null;
    function rememberFocus(event: FocusEvent) {
      const target = event.target;
      lastNavigationFocus = target instanceof Element && (target === menuButton.current || navigation.current?.contains(target))
        ? target : null;
    }
    function updateNavigation(event: MediaQueryListEvent) {
      // A browser may blur the control as soon as the media query hides it.
      const active = document.activeElement;
      const focused = active === document.body ? lastNavigationFocus : active;
      setMenuOpen(false);
      if (event.matches && focused === menuButton.current) {
        navigation.current?.querySelector('a')?.focus({ preventScroll: true });
      } else if (!event.matches && navigation.current?.contains(focused)) {
        menuButton.current?.focus({ preventScroll: true });
      }
    }
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) {
        lastNavigationFocus = null;
        setMenuOpen(false);
      }
    }
    desktop?.addEventListener?.('change', updateNavigation);
    document.addEventListener('focusin', rememberFocus);
    document.addEventListener('pointerdown', dismissOutside);
    return () => {
      desktop?.removeEventListener?.('change', updateNavigation);
      document.removeEventListener('focusin', rememberFocus);
      document.removeEventListener('pointerdown', dismissOutside);
    };
  }, [isHome]);

  function handleMenuEscape(event: KeyboardEvent<HTMLElement>) {
    if (!menuOpen || event.key !== 'Escape') return;
    event.preventDefault();
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  return <header ref={header} className={isHome ? 'site-header site-header-public' : 'site-header'} data-scrolled={isHome && scrolled} onKeyDown={handleMenuEscape}
    onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
    }}>
    <div className="site-width header-inner">
      <Brand />
      {isHome && <>
        <button className="header-menu" ref={menuButton} type="button" aria-controls="public-navigation"
          aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          onClick={() => setMenuOpen(open => !open)}>
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
        <nav ref={navigation} className="site-navigation" id="public-navigation" aria-label="Main navigation" data-open={menuOpen}>
          {sections.map(({ id, name }) => <Link key={id} to={`/#${id}`}
            aria-current={activeSection === id ? 'location' : undefined}
            onClick={() => setMenuOpen(false)}>{name}</Link>)}
          <Link className="home-store-nav" to="/store" onClick={() => setMenuOpen(false)}><ShoppingBag size={16} aria-hidden="true" /> Store</Link>
        </nav>
      </>}
      <div className="header-actions" onFocus={() => setMenuOpen(false)}>
        <ThemeControl />
        <Link className={isHome ? 'button button-primary header-sign-in' : 'button button-secondary header-sign-in'} to="/#sign-in">
          {isHome ? 'Sign in' : 'Sign-in options'} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  </header>;
}

function HomeFooter() {
  return <footer className="home-public-footer">
    <div className="site-width home-footer-inner">
      <div className="home-footer-brand">
        <Brand />
        <p>© {new Date().getFullYear()} Ayuzee</p>
      </div>
      <nav aria-label="Footer" className="home-footer-navigation">
        {footerLinks.map(({ name, links }) => <div key={name}>
          <h2>{name}</h2>
          <ul>{links.map(({ id, name: label }) => <li key={id}><Link to={`/#${id}`}>{label}</Link></li>)}</ul>
          {name === 'Discover' && <Link to="/store">Ayuzee Store</Link>}
        </div>)}
      </nav>
    </div>
  </footer>;
}

export function App() {
  const patientWorkspace = useMatch('/workspace/patient/*');
  const doctorWorkspace = useMatch('/workspace/doctor/*');
  const therapistWorkspace = useMatch('/workspace/therapist/*');
  const storeWorkspace = useMatch('/store/*');
  const hasPortalShell = patientWorkspace || doctorWorkspace || therapistWorkspace || storeWorkspace;
  const isHome = useMatch('/');
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {!hasPortalShell && <SiteHeader />}
    <Suspense fallback={<AccountLoading message="Loading account access…" />}>
      <RoutePosition />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/store/*" element={<StoreRoute />} />
        <Route path="/login" element={<Navigate to="/#sign-in" replace />} />
        <Route path="/login/:entry" element={<AccountRoute view="sign-in" />} />
        <Route path="/workspaces" element={<AccountRoute view="chooser" />} />
        <Route path="/workspace/patient/*" element={<AccountRoute view="patient" />} />
        <Route path="/workspace/doctor/*" element={<AccountRoute view="doctor" />} />
        <Route path="/workspace/therapist/*" element={<AccountRoute view="therapist" />} />
        <Route path="/workspace/:workspace" element={<AccountRoute view="workspace" />} />
        <Route path="*" element={<main id="main-content" tabIndex={-1} className="site-width account-main">
          <h1>Page not found</h1>
          <p>Return to the homepage to find the page you need.</p>
          <Link className="button button-primary" to="/">Go to homepage</Link>
        </main>} />
      </Routes>
    </Suspense>
    {isHome ? <HomeFooter /> : !hasPortalShell && <footer className="site-footer">
      <div className="site-width footer-inner">
        <Brand />
        <p>© {new Date().getFullYear()} Ayuzee</p>
        <Link to="/#sign-in">Find your sign-in <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
    </footer>}
  </>;
}
