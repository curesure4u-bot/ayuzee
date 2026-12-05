import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AboutAyuzee, HomepageHero } from './HomeIntroduction'
import { EcosystemSection } from './EcosystemSection'
import { HomeClosing, type HomeStatistic } from './HomeClosing'
import { ProductStory } from './ProductStory'
import { PatientReviews, type PublishedPatientReview } from './PatientReviews'
import './home.css'

export interface PublishedHomepageContent {
  reviews?: readonly PublishedPatientReview[]
  statistics?: readonly HomeStatistic[]
}

export default function Home({ content }: { content?: PublishedHomepageContent }) {
  return <main className="home" id="main-content" tabIndex={-1}>
    <HomepageHero />
    {!!content?.reviews?.length && <PatientReviews reviews={content.reviews} autoRotate />}
    <AboutAyuzee />
    <EcosystemSection />
    <ProductStory />
    <section className="site-width home-wrap home-section home-store-showcase" id="ayuzee-store" aria-labelledby="home-store-title">
      <img src={`${import.meta.env.BASE_URL}images/hero-ayurveda-840.jpg`} loading="lazy" decoding="async"
        width="840" height="630" alt="Herbs and oil bottles beside a brass mortar" />
      <div>
        <p className="home-kicker">Ayuzee Store</p>
        <h2 id="home-store-title">Ayurveda for everyday life.</h2>
        <p>Explore Ayurvedic products, herbal formulations and personal care in a dedicated store. Use your existing Ayuzee account for shopping.</p>
        <Link className="button button-primary" to="/store">Explore Ayuzee Store <ArrowUpRight size={17} aria-hidden="true" /></Link>
      </div>
    </section>
    <HomeClosing stats={content?.statistics} />
  </main>
}
