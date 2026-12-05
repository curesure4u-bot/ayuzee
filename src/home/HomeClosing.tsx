import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, BadgeCheck, Building2, CreditCard, Factory, FileHeart, GraduationCap,
  HandHeart, HeartPulse, LockKeyhole, Minus, Plus, ShoppingBag, Stethoscope,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { workspaceNames, type EntryRole } from '../auth/roles';
import './home-closing.css';

export interface HomeStatistic {
  id: string;
  label: string;
  value: number;
  format?: 'count' | 'rating';
}

const trustFeatures = [
  {
    title: 'Practitioner verification',
    description: 'The doctor directory lists active practitioners with verified credentials.',
    icon: BadgeCheck,
  },
  {
    title: 'Patient privacy',
    description: 'Access to medical information depends on account permissions and the patient’s care relationship.',
    icon: LockKeyhole,
  },
  {
    title: 'Payment verification',
    description: 'Paid appointments are confirmed after payment is verified. Online checkout is coming soon.',
    icon: CreditCard,
  },
  {
    title: 'Connected health records',
    description: 'Appointments, released prescriptions and treatment summaries are linked to the patient’s account.',
    icon: FileHeart,
  },
] as const;

const upcomingModules = [
  {
    title: 'Online ordering and delivery',
    description: 'Order eligible products and track purchases through Ayuzee Store.',
    icon: ShoppingBag,
  },
  {
    title: 'Ayuzee Learning',
    description: 'Explore Ayurvedic courses and professional learning resources.',
    icon: GraduationCap,
  },
  {
    title: 'Ayuzee Supplier Network',
    description: 'Connect medicine manufacturers with procurement and order management tools.',
    icon: Factory,
  },
  {
    title: 'Ayuzee Clinical Spaces',
    description: 'Discover clinic spaces and connect healthcare practitioners with venue owners.',
    icon: Building2,
  },
] as const;

const signInRoles = [
  { slug: 'patient', description: 'Explore doctors and therapies, and view your appointments and care records.', icon: HeartPulse },
  { slug: 'doctor', description: 'See your appointments, patient roster and referred treatment programmes.', icon: Stethoscope, upcoming: 'Clinical note editing coming soon' },
  { slug: 'therapist', description: 'See your assigned sessions, incoming referrals and programme progress.', icon: HandHeart, upcoming: 'Session note editing coming soon' },
  { slug: 'student', description: 'Your space for Ayurvedic courses and learning resources.', icon: GraduationCap, planned: true },
  { slug: 'provider', description: 'Your workspace for medicine supply and procurement.', icon: Factory, planned: true },
  { slug: 'venue_owner', description: 'Your workspace for clinic listings and practitioner enquiries.', icon: Building2, planned: true },
] as const satisfies readonly {
  slug: EntryRole;
  description: string;
  icon: typeof HeartPulse;
  planned?: boolean;
  upcoming?: string;
}[];

const capabilityItems = [
  { title: 'Find a practitioner', icon: Stethoscope },
  { title: 'Explore therapy options', icon: HandHeart },
  { title: 'Keep care records together', icon: FileHeart },
] as const;

const faqs = [
  {
    question: 'What is Ayuzee?',
    answer: 'Ayuzee is an Ayurvedic healthcare platform that brings patients, doctors and therapists together through dedicated workspaces.',
  },
  {
    question: 'How do I book a consultation?',
    answer: 'Sign in as a patient to find a doctor and see your appointments. Online booking and checkout are coming soon.',
  },
  {
    question: 'Can I book a therapy directly?',
    answer: 'You can explore therapies and find doctors who offer them. Direct therapy booking is coming soon. Some therapies may require a consultation first.',
  },
  {
    question: 'How are practitioners verified?',
    answer: 'The doctor directory only shows active doctors with verified credentials and an approved listing.',
  },
  {
    question: 'Can I access previous prescriptions?',
    answer: 'Yes. The Prescriptions section of your patient workspace shows prescriptions that have been released to your account.',
  },
  {
    question: 'Can I purchase medicines through Ayuzee?',
    answer: 'You can browse Ayuzee Store. Online checkout and prescription-linked ordering are coming soon.',
  },
  {
    question: 'Can I list my clinic on Ayuzee?',
    answer: 'Clinic listings are coming soon in Ayuzee Clinical Spaces.',
  },
  {
    question: 'Who can access my medical information?',
    answer: 'Patients can view their own released records. Practitioners can access the records their assigned care and account permissions allow.',
  },
] as const;

const countFormatter = new Intl.NumberFormat('en-IN');
const ratingFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function approvedStatistic(statistic: HomeStatistic) {
  return statistic.format === 'rating'
    ? Number.isFinite(statistic.value) && statistic.value >= 1 && statistic.value <= 5
    : Number.isSafeInteger(statistic.value) && statistic.value >= 0;
}

function AnimatedStatistic({ statistic }: { statistic: HomeStatistic }) {
  const { value, format } = statistic;
  const element = useRef<HTMLSpanElement>(null);
  const [animatedValue, setAnimatedValue] = useState<number>();

  useEffect(() => {
    const target = element.current;
    if (!target || format === 'rating' || value < 10 || !window.matchMedia
      || !window.requestAnimationFrame || typeof IntersectionObserver === 'undefined') return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return;

    let frame = 0;
    let startedAt: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      frame = requestAnimationFrame(update);
    }, { threshold: 0.25 });

    function update(time: number) {
      if (motion.matches) {
        setAnimatedValue(undefined);
        return;
      }
      startedAt ??= time;
      const progress = Math.min((time - startedAt) / 600, 1);
      setAnimatedValue(progress < 1 ? Math.round(value * (1 - (1 - progress) ** 3)) : undefined);
      if (progress < 1) frame = requestAnimationFrame(update);
    }

    function reduceMotion() {
      if (!motion.matches) return;
      observer.disconnect();
      cancelAnimationFrame(frame);
      setAnimatedValue(undefined);
    }

    observer.observe(target);
    motion.addEventListener('change', reduceMotion);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', reduceMotion);
      cancelAnimationFrame(frame);
    };
  }, [format, value]);

  return <div className="closing-stat">
    <dt>{statistic.label}</dt>
    <dd>
      {format === 'rating' ? <>{ratingFormatter.format(value)} <span>out of 5</span></> : <>
        <span className="visually-hidden">{countFormatter.format(value)}</span>
        <span className="closing-stat-number" ref={element} aria-hidden="true">{countFormatter.format(animatedValue ?? value)}</span>
      </>}
    </dd>
  </div>;
}

export function HomeClosing({ stats = [] }: { stats?: readonly HomeStatistic[] }) {
  const metrics = stats.filter(approvedStatistic);

  return <>
    <section className="home-closing-section closing-impact" id="impact" tabIndex={-1} aria-labelledby="impact-title">
      <div className="site-width closing-impact-layout">
        <div className="closing-heading">
          <h2 id="impact-title">Care that connects.</h2>
          <p>Building a connected Ayurvedic healthcare community.</p>
        </div>
        {metrics.length > 0 ? <dl className="closing-stat-grid">
          {metrics.map(statistic => <AnimatedStatistic key={`${statistic.id}:${statistic.value}:${statistic.format}`} statistic={statistic} />)}
        </dl> : <ul className="closing-capabilities">
          {capabilityItems.map(({ title, icon: Icon }) => <li key={title}>
            <Icon size={23} strokeWidth={1.75} aria-hidden="true" />
            <span>{title}</span>
          </li>)}
        </ul>}
      </div>
    </section>

    <section className="home-closing-section closing-trust" id="trust" tabIndex={-1} aria-labelledby="trust-title">
      <div className="site-width">
        <div className="closing-heading closing-heading-centered">
          <h2 id="trust-title">Care built on trust.</h2>
        </div>
        <ul className="closing-feature-grid">
          {trustFeatures.map(({ title, description, icon: Icon }) => <li className="closing-feature" key={title}>
            <span className="closing-icon"><Icon size={22} strokeWidth={1.7} aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>)}
        </ul>
      </div>
    </section>

    <section className="home-closing-section closing-future" id="coming-soon" tabIndex={-1} aria-labelledby="future-title">
      <div className="site-width">
        <div className="closing-heading closing-heading-centered">
          <h2 id="future-title">We’re building more than a healthcare platform.</h2>
          <p>The next chapter brings together Ayurvedic commerce, education and clinical spaces.</p>
        </div>
        <ul className="closing-feature-grid">
          {upcomingModules.map(({ title, description, icon: Icon }) => <li className="closing-feature" key={title}>
            <span className="closing-icon"><Icon size={22} strokeWidth={1.7} aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p>{description}</p>
            <span className="closing-status">Coming Soon</span>
          </li>)}
        </ul>
      </div>
    </section>

    <section className="home-closing-section closing-sign-in" id="sign-in" tabIndex={-1} aria-labelledby="sign-in-title">
      <div className="site-width">
        <div className="closing-heading closing-heading-centered">
          <p className="closing-eyebrow">Your journey starts here</p>
          <h2 id="sign-in-title">One platform. Six possibilities.</h2>
          <p>Choose your role to enter your dedicated Ayuzee workspace.</p>
        </div>
        <ul className="closing-role-grid">
          {signInRoles.map(({ slug, description, icon: Icon, ...role }) => {
            const upcoming = 'upcoming' in role ? role.upcoming : 'planned' in role ? 'Features coming soon' : '';
            return <li key={slug}>
            <Link
              className="closing-role"
              to={`/login/${slug}`}
              aria-labelledby={`closing-action-${slug}`}
              aria-describedby={`closing-description-${slug}${upcoming ? ` closing-status-${slug}` : ''}`}
            >
              <span className="closing-icon"><Icon size={23} strokeWidth={1.75} aria-hidden="true" /></span>
              <h3>{workspaceNames[slug]}</h3>
              <p id={`closing-description-${slug}`}>{description}</p>
              {upcoming && <span className="closing-status" id={`closing-status-${slug}`}>{upcoming}</span>}
              <span id={`closing-action-${slug}`} className="closing-role-action">{workspaceNames[slug]} sign in <ArrowRight size={17} aria-hidden="true" /></span>
            </Link>
            </li>;
          })}
        </ul>
      </div>
    </section>

    <section className="home-closing-section closing-faq" id="faq" tabIndex={-1} aria-labelledby="faq-title">
      <div className="site-width">
        <div className="closing-heading closing-heading-centered">
          <h2 id="faq-title">A few things you might want to know.</h2>
        </div>
        <div className="closing-faq-list">
          {faqs.map(({ question, answer }) => <details className="closing-faq-item" name="ayuzee-home-faq" key={question}>
            <summary>
              {question}
              <span className="closing-faq-indicator" aria-hidden="true">
                <Plus className="closing-faq-plus" size={19} />
                <Minus className="closing-faq-minus" size={19} />
              </span>
            </summary>
            <div className="closing-faq-answer"><p>{answer}</p></div>
          </details>)}
        </div>
      </div>
    </section>
  </>;
}
