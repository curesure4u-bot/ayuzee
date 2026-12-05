import { useEffect, useId, useRef, useState, type TouchEvent } from 'react'
import { ArrowLeft, ArrowRight, BadgeCheck, Star } from 'lucide-react'

export type PublishedPatientReview = {
  id: string
  quote: string
  attribution?: string
  rating?: number
  title?: string
  category?: string
  verifiedAppointment?: boolean
}

type Direction = 'next' | 'previous'
type Swipe = { id: number; x: number; y: number; horizontal: boolean }

const rotationInterval = 9000
const motionPreference = '(prefers-reduced-motion: reduce)'
const swipeThreshold = 48

function ratingLabel(rating?: number) {
  return typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 5
    ? `${rating} out of 5`
    : undefined
}

export function PatientReviews({
  reviews,
  autoRotate = false,
}: {
  reviews: readonly PublishedPatientReview[]
  autoRotate?: boolean
}) {
  const titleId = useId()
  const slidesId = useId()
  const section = useRef<HTMLElement>(null)
  const [visibleLimit, setVisibleLimit] = useState(1)
  const [{ index, direction }, setSlide] = useState<{ index: number; direction?: Direction }>({ index: 0 })
  const swipe = useRef<Swipe>()
  const [announcement, setAnnouncement] = useState('')
  const [rotationRequested, setRotationRequested] = useState(autoRotate)
  const [hovering, setHovering] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window === 'undefined' || !window.matchMedia || window.matchMedia(motionPreference).matches,
  )
  const [pageVisible, setPageVisible] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'visible',
  )
  const reviewCount = reviews.length
  const activeIndex = Math.min(index, Math.max(0, reviewCount - 1))
  const visibleCount = Math.min(reviewCount, visibleLimit)
  const firstVisible = Math.min(activeIndex, reviewCount - visibleCount)
  const hasMore = reviewCount > visibleCount
  const showRotation = autoRotate && hasMore && !reducedMotion
  const rotating = showRotation && rotationRequested && pageVisible && !hovering

  useEffect(() => {
    const target = section.current
    if (!target || typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      setVisibleLimit(width >= 920 ? 3 : width >= 640 ? 2 : 1)
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [reviewCount])

  useEffect(() => {
    if (!autoRotate || reviewCount < 2 || !window.matchMedia) return

    const preference = window.matchMedia(motionPreference)
    function updatePreference() {
      setReducedMotion(preference.matches)
      if (preference.matches) setRotationRequested(false)
    }
    function updateVisibility() {
      setPageVisible(document.visibilityState === 'visible')
    }

    updatePreference()
    updateVisibility()
    preference.addEventListener('change', updatePreference)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      preference.removeEventListener('change', updatePreference)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [autoRotate, reviewCount])

  useEffect(() => {
    if (!rotating) return

    const timer = window.setTimeout(() => {
      if (document.visibilityState !== 'visible' || window.matchMedia(motionPreference).matches) return
      setSlide({ index: (activeIndex + 1) % reviewCount, direction: 'next' })
    }, rotationInterval)

    return () => window.clearTimeout(timer)
  }, [activeIndex, reviewCount, rotating])

  function stopRotation() {
    setRotationRequested(false)
  }

  function toggleRotation() {
    setAnnouncement('')
    setRotationRequested((requested) => !requested)
  }

  function selectReview(nextIndex: number, direction: Direction) {
    stopRotation()
    if (nextIndex === activeIndex) return

    const { quote, attribution, rating } = reviews[nextIndex]
    const label = ratingLabel(rating)
    setSlide({ index: nextIndex, direction })
    setAnnouncement(
      [`Review ${nextIndex + 1} of ${reviewCount}.`, quote, attribution, label && `Rated ${label}.`]
        .filter(Boolean).join(' '),
    )
  }

  function moveReview(direction: Direction) {
    const offset = direction === 'next' ? 1 : -1
    selectReview((activeIndex + reviewCount + offset) % reviewCount, direction)
  }

  function startSwipe(event: TouchEvent<HTMLDivElement>) {
    swipe.current = undefined
    if (reviewCount < 2 || event.touches.length !== 1) return

    const touch = event.touches[0]
    swipe.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY, horizontal: false }
    stopRotation()
  }

  function trackSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current
    if (!start) return

    const touch = event.touches[0]
    if (event.touches.length !== 1 || touch.identifier !== start.id) {
      swipe.current = undefined
      return
    }

    const horizontalDistance = Math.abs(touch.clientX - start.x)
    const verticalDistance = Math.abs(touch.clientY - start.y)
    if (!start.horizontal && Math.max(horizontalDistance, verticalDistance) >= 10) {
      if (horizontalDistance > verticalDistance * 1.25) start.horizontal = true
      else swipe.current = undefined
    }
  }

  function finishSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current
    swipe.current = undefined
    const touch = event.changedTouches[0]
    if (!start || reviewCount < 2 || event.touches.length || event.changedTouches.length !== 1 || touch.identifier !== start.id) return

    const offset = touch.clientX - start.x
    if (Math.abs(offset) >= swipeThreshold && Math.abs(offset) > Math.abs(touch.clientY - start.y) * 1.25) {
      moveReview(offset < 0 ? 'next' : 'previous')
    }
  }

  if (!reviewCount) return null

  return (
    <section
      ref={section}
      className="site-width home-wrap home-section home-review"
      id="patient-review"
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-roledescription={hasMore ? 'carousel' : undefined}
      onFocusCapture={stopRotation}
      onMouseEnter={() => { setHovering(true); stopRotation() }}
      onMouseLeave={() => setHovering(false)}
    >
      <div className="home-review-heading home-section-intro home-centered">
        <p className="home-kicker">Real experiences</p>
        <h2 id={titleId}>Every journey is personal.</h2>
        {showRotation && (
          <button className="home-review-rotation" type="button" onClick={toggleRotation} aria-controls={slidesId}>
            {rotationRequested ? 'Pause rotation' : 'Start rotation'}
          </button>
        )}
      </div>
        <div
          className="home-review-slides"
          id={slidesId}
          data-direction={direction}
          data-swipeable={hasMore || undefined}
          data-visible-count={visibleCount}
          onTouchStart={startSwipe}
          onTouchMove={trackSwipe}
          onTouchEnd={finishSwipe}
          onTouchCancel={() => { swipe.current = undefined }}
        >
          {reviews.map(({ id, quote, attribution, rating, title, category, verifiedAppointment }, reviewIndex) => {
            const label = ratingLabel(rating)
            const visible = reviewIndex >= firstVisible && reviewIndex < firstVisible + visibleCount
            return (
              <div
                aria-hidden={!visible}
                aria-label={hasMore ? `${reviewIndex + 1} of ${reviewCount}` : undefined}
                aria-roledescription={hasMore ? 'slide' : undefined}
                className="home-review-slide"
                data-active={reviewIndex === activeIndex || undefined}
                hidden={!visible}
                key={id}
                role={hasMore ? 'group' : undefined}
              >
                {label && (
                  <p className="home-review-rating">
                    <span className="home-review-stars" aria-hidden="true">{Array.from({ length: 5 }, (_, star) =>
                      <Star key={star} size={15} fill={star < Math.floor(rating ?? 0) ? 'currentColor' : 'none'} />)}</span>
                    {label}
                  </p>
                )}
                {title && <h3>{title}</h3>}
                <blockquote>“{quote}”</blockquote>
                {(attribution || category) && <p className="home-review-attribution">{[attribution, category].filter(Boolean).join(' · ')}</p>}
                {verifiedAppointment && <p className="home-review-attribution"><BadgeCheck size={15} aria-hidden="true" /> Verified appointment</p>}
              </div>
            )
          })}
        </div>
      {hasMore && (
        <>
          <div className="home-review-controls">
            <div className="home-review-dots" role="group" aria-label="Choose a review">
              {reviews.map(({ id }, reviewIndex) => (
                <button
                  aria-controls={slidesId}
                  aria-label={`Show review ${reviewIndex + 1} of ${reviewCount}`}
                  aria-pressed={reviewIndex === activeIndex}
                  key={id}
                  onClick={() => selectReview(reviewIndex, reviewIndex > activeIndex ? 'next' : 'previous')}
                  type="button"
                >
                  <span />
                </button>
              ))}
            </div>
            <div className="home-review-arrows">
              <button aria-controls={slidesId} aria-label="Previous review" onClick={() => moveReview('previous')} type="button">
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
              <button aria-controls={slidesId} aria-label="Next review" onClick={() => moveReview('next')} type="button">
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          <span className="visually-hidden" role="status" aria-atomic="true">{announcement}</span>
        </>
      )}
    </section>
  )
}
