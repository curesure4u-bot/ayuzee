import { useState } from 'react'
import { Briefcase, Building2, GraduationCap, HandHeart, HeartPulse, Leaf, Stethoscope } from 'lucide-react'

const ecosystemRoles = [
  { id: 'patient', name: 'Patients', icon: HeartPulse, x: 400, y: 37,
    detail: 'Discover doctors and therapies, track visits and read prescriptions or care records shared with you.' },
  { id: 'doctor', name: 'Doctors', icon: Stethoscope, x: 660, y: 84,
    detail: 'See your assigned consultations, patient roster and referred treatment programmes.' },
  { id: 'therapist', name: 'Therapists', icon: HandHeart, x: 660, y: 209,
    detail: 'Review assigned therapy sessions, incoming referrals and treatment programme progress.' },
  { id: 'student', name: 'Students', icon: GraduationCap, x: 400, y: 258, future: true,
    detail: 'A dedicated learning space for Ayurvedic courses is planned.' },
  { id: 'provider', name: 'Service providers', icon: Briefcase, x: 140, y: 209, future: true,
    detail: 'The planned supplier network will connect Ayurvedic product manufacturers and service providers.' },
  { id: 'venue_owner', name: 'Venue owners', icon: Building2, x: 140, y: 84, future: true,
    detail: 'A future venue workspace will help owners share listings for clinical spaces.' },
] as const

type EcosystemRole = typeof ecosystemRoles[number]
type RoleId = EcosystemRole['id']

function isPlanned(role: EcosystemRole) {
  return 'future' in role
}

export function EcosystemSection() {
  const [selected, setSelected] = useState<RoleId>('patient')
  const [hovered, setHovered] = useState<RoleId>()
  const active = ecosystemRoles.find(role => role.id === (hovered ?? selected)) ?? ecosystemRoles[0]

  return <section className="site-width home-wrap home-section home-ecosystem" id="ecosystem" tabIndex={-1} aria-labelledby="ecosystem-title">
    <div className="home-section-intro home-centered">
      <h2 id="ecosystem-title">Healthcare works better when it’s connected.</h2>
      <p>See how Ayuzee brings patients, practitioners and the wider Ayurvedic community together.</p>
    </div>
    <div className="home-network" onMouseLeave={() => setHovered(undefined)}>
      <svg className="home-network-lines" aria-hidden="true" viewBox="0 0 800 290" preserveAspectRatio="none">
        {ecosystemRoles.map(role => <line key={role.id} x1={400} y1={146} x2={role.x} y2={role.y}
          data-planned={isPlanned(role) || undefined} data-active={active.id === role.id || undefined} vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div className="home-network-brand"><Leaf size={25} aria-hidden="true" /><strong>ayuzee.</strong></div>
      {ecosystemRoles.map(role => <button
        key={role.id} className="home-network-role" type="button"
        data-role={role.id} data-planned={isPlanned(role) || undefined} data-active={active.id === role.id || undefined}
        aria-controls="ecosystem-role-description" aria-pressed={selected === role.id}
        onMouseEnter={() => setHovered(role.id)}
        onFocus={() => setHovered(role.id)} onBlur={() => setHovered(undefined)}
        onClick={() => { setSelected(role.id); setHovered(undefined) }}>
        <role.icon size={18} aria-hidden="true" />{role.name}{isPlanned(role) && <span className="visually-hidden">, coming soon</span>}
      </button>)}
    </div>
    <div className="home-network-description" id="ecosystem-role-description" aria-live="polite" aria-atomic="true">
      <strong>{active.name}{isPlanned(active) && <span>Coming soon</span>}</strong>
      <p>{active.detail}</p>
    </div>
    <div className="home-ecosystem-benefits" id="benefits" tabIndex={-1}>
      <article><h3>For patients</h3><p>Explore care options and find appointments, prescriptions and records in your workspace.</p></article>
      <article><h3>For doctors</h3><p>A workspace designed around consultations, patient records and treatment follow-ups.</p></article>
    </div>
  </section>
}
