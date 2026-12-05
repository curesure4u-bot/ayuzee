import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowRight, CalendarDays, ChevronDown, ChevronRight, ClipboardList, Clock3, FileText,
  HeartPulse, Search, ShieldCheck, ShoppingBag, Stethoscope, UserRound,
} from 'lucide-react';
import './product-story.css';

function Preview({ children }: { children: ReactNode }) {
  return <figure className="home-product-preview" aria-hidden="true">
    <div>{children}</div>
  </figure>;
}

function PreviewLines({ labels }: { labels: readonly string[] }) {
  return <ul className="home-preview-lines">
    {labels.map(label => <li key={label}><span>{label}</span><i /></li>)}
  </ul>;
}

function AppointmentPreview() {
  return <Preview>
    <div className="home-preview-profile">
      <span className="home-preview-icon"><UserRound size={22} /></span>
      <div><strong>Choose a practitioner</strong><small>Initial consultation · In clinic</small></div>
    </div>
    <div className="home-preview-calendar">
      <div className="home-preview-label"><CalendarDays size={15} /> Select a date</div>
      <div className="home-preview-dates">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(day => <span key={day} data-selected={day === 'Wed' || undefined}>{day}</span>)}
      </div>
      <div className="home-preview-label"><Clock3 size={15} /> Choose a time</div>
      <div className="home-preview-slots"><span>Available slot</span><span data-selected>Selected slot</span></div>
    </div>
  </Preview>;
}

function PrescriptionPreview() {
  return <Preview>
    <div className="home-preview-profile">
      <span className="home-preview-icon"><FileText size={18} /></span>
      <div><strong>Prescription</strong><small>Prescriber and issue date</small></div>
      <span className="home-preview-badge">Issued</span>
    </div>
    <PreviewLines labels={['Medication', 'Directions']} />
  </Preview>;
}

function ProgressPreview() {
  return <Preview>
    <div className="home-preview-profile">
      <span className="home-preview-icon"><HeartPulse size={18} /></span>
      <div><strong>Treatment programme</strong><small>Session timeline</small></div>
    </div>
    <div className="home-preview-progress" />
    <div className="home-preview-progress-labels"><span>Completed sessions</span><span>Remaining</span></div>
  </Preview>;
}

function RecordsPreview() {
  return <Preview>
    <div className="home-preview-profile"><span className="home-preview-icon"><ClipboardList size={18} /></span><strong>Care timeline</strong></div>
    <PreviewLines labels={['Consultation', 'Prescription', 'Therapy session', 'Treatment summary']} />
  </Preview>;
}

function DiscoveryPreview() {
  return <Preview>
    <div className="home-preview-profile"><span className="home-preview-icon"><Search size={18} /></span><strong>Browse practitioners</strong></div>
    <div className="home-preview-search"><Search size={16} /><span>Search by name or speciality</span></div>
    <div className="home-preview-profile home-preview-result">
      <span className="home-preview-icon"><UserRound size={19} /></span>
      <div><strong>Practitioner profile</strong><small>Qualifications and care focus</small></div>
      <ShieldCheck size={17} />
    </div>
  </Preview>;
}

function SectionIntro({ id, label, title, children }: { id: string; label: string; title: string; children?: ReactNode }) {
  return <div className="home-section-intro home-story-intro">
    <div>
      <div className="home-kicker">{label}</div>
      <h2 id={id}>{title}</h2>
    </div>
    {children && <p>{children}</p>}
  </div>;
}

function Features() {
  return <section className="site-width home-wrap home-section home-product-features" id="features" tabIndex={-1} aria-labelledby="features-title">
    <SectionIntro id="features-title" label="Platform features" title="Everything your care journey needs.">
      From your first consultation to ongoing treatment, Ayuzee keeps the important parts of your healthcare journey connected.
    </SectionIntro>
    <div className="home-feature-core home-enter">
      <article className="home-story-card home-feature-appointment">
        <div className="home-story-card-copy">
          <span className="home-story-icon" aria-hidden="true"><CalendarDays size={22} /></span>
          <h3>Healthcare, on your schedule.</h3>
          <p>Find a practitioner and keep track of your appointments.</p>
          <span className="home-coming-soon">Online booking coming soon</span>
        </div>
        <AppointmentPreview />
      </article>
      <div className="home-feature-secondary">
        <article className="home-story-card home-feature-prescriptions">
          <h3>Your prescriptions, always accessible.</h3>
          <p>Return to the prescriptions your practitioner has issued to you.</p>
          <PrescriptionPreview />
        </article>
        <article className="home-story-card home-feature-progress">
          <h3>Follow your treatment progress.</h3>
          <p>See completed and upcoming sessions in one timeline.</p>
          <span className="home-coming-soon">Coming soon</span>
          <ProgressPreview />
        </article>
      </div>
    </div>
    <div className="home-feature-support">
      <article className="home-story-card">
        <span className="home-story-icon" aria-hidden="true"><ClipboardList size={21} /></span>
        <h3>Your health history, together.</h3>
        <p>Find your released records and treatment summaries in your workspace.</p>
      </article>
      <article className="home-story-card">
        <span className="home-story-icon" aria-hidden="true"><ShieldCheck size={21} /></span>
        <h3>Know who’s caring for you.</h3>
        <p>Review qualifications and professional details on published practitioner profiles.</p>
      </article>
      <article className="home-story-card">
        <span className="home-story-icon" aria-hidden="true"><Stethoscope size={21} /></span>
        <h3>Better coordination between practitioners.</h3>
        <p>Bring therapy referrals and follow-up reports into the same care plan.</p>
        <span className="home-coming-soon">Coming soon</span>
      </article>
    </div>
    <article className="home-story-card home-feature-medicine">
      <span className="home-story-icon" aria-hidden="true"><ShoppingBag size={24} /></span>
      <div>
        <span className="home-coming-soon">Coming soon</span>
        <h3>From prescription to doorstep.</h3>
        <p>Find and order medicines linked to your prescription.</p>
      </div>
      <div className="home-medicine-preview" aria-hidden="true"><span><FileText size={23} /></span><ArrowRight size={18} /><span><ShoppingBag size={23} /></span></div>
    </article>
  </section>;
}

const steps = [
  { id: 'discover', title: 'Discover', copy: 'Find an Ayurvedic doctor or explore therapy categories.', previewTitle: 'Find the right place to start.', Preview: DiscoveryPreview },
  { id: 'book', title: 'Book', copy: 'Choose a clinic, date and time. Online booking is coming soon.', previewTitle: 'Choose an appointment time.', Preview: AppointmentPreview },
  { id: 'consult', title: 'Consult', copy: 'Discuss your needs with a practitioner and review any prescription they issue.', previewTitle: 'See what your practitioner shares.', Preview: PrescriptionPreview },
  { id: 'continue', title: 'Continue treatment', copy: 'Track sessions and follow-ups. Programme tracking is coming soon.', previewTitle: 'Follow the sessions in your care plan.', Preview: ProgressPreview },
  { id: 'connected', title: 'Stay connected', copy: 'Return to your issued prescriptions and released records from your dashboard.', previewTitle: 'Find your care records in one place.', Preview: RecordsPreview },
] as const;

function Journey() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function navigateSteps(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % steps.length; break;
      case 'ArrowUp': next = (index + steps.length - 1) % steps.length; break;
      case 'Home': next = 0; break;
      case 'End': next = steps.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  return <section className="site-width home-wrap home-section home-product-journey" id="how-it-works" tabIndex={-1} aria-labelledby="product-journey-title">
    <SectionIntro id="product-journey-title" label="How it works" title="Your journey to connected care." />
    <div className="home-journey-layout">
      <div className="home-journey-tabs" role="tablist" aria-label="Care journey steps" aria-orientation="vertical">
        {steps.map(({ id, title, copy }, index) => <button key={id} ref={element => { tabs.current[index] = element; }}
          id={`home-journey-tab-${id}`} type="button" role="tab" aria-selected={active === index} tabIndex={active === index ? 0 : -1}
          aria-controls={`home-journey-panel-${id}`} aria-labelledby={`home-journey-label-${id}`} aria-describedby={`home-journey-desc-${id}`}
          onClick={() => setActive(index)} onKeyDown={event => navigateSteps(event, index)}>
          <span className="home-journey-step-number" aria-hidden="true">{index + 1}</span>
          <span className="home-journey-step-copy"><strong id={`home-journey-label-${id}`}>{title}</strong><span id={`home-journey-desc-${id}`}>{copy}</span></span>
          <ChevronRight className="home-journey-step-arrow" size={19} aria-hidden="true" />
        </button>)}
      </div>
      <div className="home-journey-preview-pane">
        {steps.map(({ id, previewTitle, Preview: StepPreview }, index) => <div key={id} className="home-journey-panel" role="tabpanel" tabIndex={active === index ? 0 : -1}
          id={`home-journey-panel-${id}`} aria-labelledby={`home-journey-tab-${id}`} hidden={active !== index}>
          {active === index && <><h3>{previewTitle}</h3><StepPreview /></>}
        </div>)}
      </div>
    </div>
  </section>;
}

const categories = [
  { id: 'consultations', title: 'Ayurvedic consultations', description: 'Talk with a practitioner about your health concerns and care goals.',
    action: 'About consultations', more: 'A consultation is a chance to share your health history, ask questions and discuss whether any next steps are appropriate.', image: 'hero', alt: 'Fresh herbs and oils beside a brass mortar and pestle' },
  { id: 'therapies', title: 'Practitioner-led therapies', description: 'Learn about therapies a practitioner may consider as part of your care.',
    action: 'About therapy sessions', more: 'Ask your practitioner what a session involves and whether you need an assessment before taking part.', image: 'room', alt: 'A brass vessel and folded linens in an Ayurvedic therapy room' },
  { id: 'programmes', title: 'Treatment programmes', description: 'Understand how a care plan can bring sessions and follow-ups together.',
    action: 'About treatment plans', more: 'Your practitioner can explain the proposed steps, when to review your care and who to contact with questions.', image: 'hero', alt: 'Botanical ingredients laid out for Ayurvedic preparation' },
] as const;

function ExploreAyurveda() {
  const imageDirectory = `${import.meta.env.BASE_URL}images/`;
  return <section className="site-width home-wrap home-section home-product-discovery" id="explore-ayurveda" tabIndex={-1} aria-labelledby="product-discovery-title">
    <SectionIntro id="product-discovery-title" label="Explore Ayurveda" title="Discover the world of Ayurvedic care.">
      Learn about practitioner-led consultations, therapies and treatment planning.
    </SectionIntro>
    <ul className="home-discovery-rail" role="list" aria-label="Ways to explore Ayurvedic care">
      {categories.map(category => {
        const isRoom = category.image === 'room';
        const small = isRoom ? 'therapy-room-480.jpg' : 'hero-ayurveda-480.jpg';
        const large = isRoom ? 'therapy-room-780.jpg' : 'hero-ayurveda-840.jpg';
        return <li key={category.id}>
          <article className="home-discovery-card" data-category={category.id}>
            <img className="home-discovery-image" src={`${imageDirectory}${small}`} srcSet={`${imageDirectory}${small} 480w, ${imageDirectory}${large} ${isRoom ? 780 : 840}w`}
              sizes="(min-width: 90rem) 440px, (min-width: 56rem) 31vw, (min-width: 41rem) 42vw, 82vw" width={isRoom ? 1200 : 1600} height={isRoom ? 900 : 1200}
              alt={category.alt} loading="lazy" decoding="async" />
            <div className="home-discovery-copy">
              <h3>{category.title}</h3>
              <p>{category.description}</p>
              <details>
                <summary className="home-text-link">{category.action}<ChevronDown size={16} aria-hidden="true" /></summary>
                <p>{category.more}</p>
              </details>
            </div>
          </article>
        </li>;
      })}
    </ul>
  </section>;
}

export function ProductStory() {
  return <><Features /><Journey /><ExploreAyurveda /></>;
}
