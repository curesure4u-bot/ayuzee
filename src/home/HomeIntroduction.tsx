import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'

const images = `${import.meta.env.BASE_URL}images/`

export function HomepageHero() {
  return <section className="site-width home-wrap home-hero" id="home" tabIndex={-1} aria-labelledby="hero-title">
    <div className="home-hero-content home-hero-intro">
      <p className="home-kicker">Traditional wisdom. Connected care.</p>
      <h1 id="hero-title">Ayurveda, <span>reimagined</span> for modern life.</h1>
      <p>Discover Ayurvedic doctors and therapies, and manage your appointments, prescriptions and care records in one place.</p>
      <div className="home-hero-actions">
        <Link className="button button-primary" to="/#sign-in">Get started <ArrowUpRight size={17} aria-hidden="true" /></Link>
        <Link className="button button-secondary" to="/#about">Discover Ayuzee <ArrowDown size={17} aria-hidden="true" /></Link>
      </div>
    </div>
    <div className="home-hero-image">
      <img alt="Fresh Ayurvedic herbs and oils beside a brass mortar and pestle" width="1600" height="1200"
        fetchPriority="high" sizes="(min-width: 86rem) 690px, (min-width: 48rem) 49vw, calc(100vw - 46px)"
        srcSet={`${images}hero-ayurveda-480.jpg 480w, ${images}hero-ayurveda-840.jpg 840w, ${images}hero-ayurveda-1160.jpg 1160w, ${images}hero-ayurveda.jpg 1600w`}
        src={`${images}hero-ayurveda.jpg`} />
    </div>
  </section>
}

export function AboutAyuzee() {
  return <section className="site-width home-wrap home-section home-about" id="about" tabIndex={-1} aria-labelledby="about-title">
    <div className="home-about-copy">
      <p className="home-kicker">About Ayuzee</p>
      <h2 id="about-title">One platform.<br /> An entire healthcare ecosystem.</h2>
      <p>Ayuzee brings Ayurvedic care together in one place. Patients can discover practitioners and therapies, then return to their own appointments, prescriptions and care records.</p>
      <Link className="home-text-link" to="/#ecosystem">Explore the Ayuzee ecosystem <ArrowRight size={18} aria-hidden="true" /></Link>
    </div>
    <div className="home-about-image home-enter">
      <img alt="A brass vessel and folded linens in an Ayurvedic therapy room" width="1200" height="900"
        loading="lazy" decoding="async" sizes="(min-width: 86rem) 680px, (min-width: 48rem) 47vw, calc(100vw - 28px)"
        srcSet={`${images}therapy-room-480.jpg 480w, ${images}therapy-room-780.jpg 780w, ${images}therapy-room.jpg 1200w`}
        src={`${images}therapy-room.jpg`} />
    </div>
  </section>
}
