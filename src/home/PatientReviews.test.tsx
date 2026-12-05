// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PatientReviews } from './PatientReviews'

const reviews = [
  { id: 'review-1', quote: 'First carousel test fixture' },
  { id: 'review-2', quote: 'Second carousel test fixture' },
]
let host: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function visibleReview() {
  return host.querySelector('[data-active] blockquote')?.textContent
}

function mockMotion(reduce = false) {
  const media = new EventTarget()
  Object.assign(media, { matches: reduce })
  vi.stubGlobal('matchMedia', vi.fn(() => media))
}

function touch(identifier: number, clientX: number, clientY: number) {
  return { identifier, clientX, clientY }
}

function sendTouch(target: Element, type: string, touches: ReturnType<typeof touch>[], changedTouches = touches) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { touches, changedTouches })
  target.dispatchEvent(event)
  return event
}

it('wraps through approved slides and announces manual selection', () => {
  act(() => root.render(<PatientReviews reviews={reviews} />))
  expect(visibleReview()).toContain(reviews[0].quote)
  const previous = host.querySelector<HTMLButtonElement>('[aria-label="Previous review"]')!
  act(() => previous.click())
  expect(visibleReview()).toContain(reviews[1].quote)
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Review 2 of 2.')

  const first = host.querySelector<HTMLButtonElement>('[aria-label="Show review 1 of 2"]')!
  act(() => first.click())
  expect(visibleReview()).toContain(reviews[0].quote)
  expect(host.querySelectorAll('[aria-hidden="true"].home-review-slide')).toHaveLength(1)
})

it('waits while hovered and starts again only on explicit request', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  mockMotion()
  act(() => root.render(<PatientReviews reviews={reviews} autoRotate />))
  const carousel = host.querySelector('section')!
  act(() => vi.advanceTimersByTime(9000))
  expect(visibleReview()).toContain(reviews[1].quote)
  expect(host.querySelector('[role="status"]')?.textContent).toBe('')

  act(() => {
    carousel.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
  const rotation = host.querySelector<HTMLButtonElement>('.home-review-rotation')!
  expect(rotation.textContent).toBe('Start rotation')
  act(() => {
    rotation.click()
    vi.advanceTimersByTime(18000)
  })
  expect(visibleReview()).toContain(reviews[1].quote)
  act(() => carousel.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })))
  act(() => vi.advanceTimersByTime(9000))
  expect(visibleReview()).toContain(reviews[0].quote)

  const next = host.querySelector<HTMLButtonElement>('[aria-label="Next review"]')!
  act(() => next.focus())
  expect(rotation.textContent).toBe('Start rotation')
  act(() => vi.advanceTimersByTime(18000))
  expect(visibleReview()).toContain(reviews[0].quote)
})

it('uses manual controls when reduced motion is requested', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  mockMotion(true)
  act(() => root.render(<PatientReviews reviews={reviews} autoRotate />))
  act(() => vi.advanceTimersByTime(18000))
  expect(visibleReview()).toContain(reviews[0].quote)
  expect(host.querySelector('.home-review-rotation')).toBeNull()
  expect(host.querySelector('[aria-label="Next review"]')).not.toBeNull()
})

it('advances and reverses a review by swiping horizontally', () => {
  act(() => root.render(<PatientReviews reviews={reviews} />))
  const slides = host.querySelector('.home-review-slides')!

  act(() => {
    sendTouch(slides, 'touchstart', [touch(1, 150, 30)])
    sendTouch(slides, 'touchmove', [touch(1, 120, 32)])
    sendTouch(slides, 'touchend', [], [touch(1, 70, 34)])
  })
  expect(visibleReview()).toContain(reviews[1].quote)
  expect(slides.getAttribute('data-direction')).toBe('next')
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Review 2 of 2.')

  act(() => {
    sendTouch(slides, 'touchstart', [touch(2, 30, 36)])
    sendTouch(slides, 'touchmove', [touch(2, 80, 37)])
    sendTouch(slides, 'touchend', [], [touch(2, 92, 39)])
  })
  expect(visibleReview()).toContain(reviews[0].quote)
  expect(slides.getAttribute('data-direction')).toBe('previous')
})

it('leaves the current review in place during vertical scroll, pinch and cancellation', () => {
  act(() => root.render(<PatientReviews reviews={reviews} />))
  const slides = host.querySelector('.home-review-slides')!

  act(() => {
    sendTouch(slides, 'touchstart', [touch(1, 35, 25)])
    const verticalMove = sendTouch(slides, 'touchmove', [touch(1, 40, 90)])
    expect(verticalMove.defaultPrevented).toBe(false)
    sendTouch(slides, 'touchend', [], [touch(1, 145, 103)])

    sendTouch(slides, 'touchstart', [touch(2, 35, 25)])
    sendTouch(slides, 'touchstart', [touch(2, 35, 25), touch(3, 125, 25)], [touch(3, 125, 25)])
    sendTouch(slides, 'touchend', [touch(2, 145, 25)], [touch(3, 125, 25)])
    sendTouch(slides, 'touchend', [], [touch(2, 145, 25)])

    sendTouch(slides, 'touchstart', [touch(4, 35, 25)])
    sendTouch(slides, 'touchmove', [touch(4, 90, 25)])
    sendTouch(slides, 'touchcancel', [], [touch(4, 95, 25)])
    sendTouch(slides, 'touchend', [], [touch(4, 145, 25)])
  })
  expect(visibleReview()).toContain(reviews[0].quote)
  expect(host.querySelector('[role="status"]')?.textContent).toBe('')
})

it('only renders a finite review rating from one to five', () => {
  const ratedReviews = [
    { ...reviews[0], rating: 4.5 },
    { ...reviews[1], rating: 6 },
    { id: 'review-3', quote: 'Third carousel test fixture', rating: Number.NaN },
    { id: 'review-4', quote: 'Fourth carousel test fixture' },
  ]
  act(() => root.render(<PatientReviews reviews={ratedReviews} />))
  expect([...host.querySelectorAll('.home-review-rating')].map(rating => rating.textContent)).toEqual(['4.5 out of 5'])

  const previous = host.querySelector<HTMLButtonElement>('[aria-label="Previous review"]')!
  const next = host.querySelector<HTMLButtonElement>('[aria-label="Next review"]')!
  act(() => previous.click())
  act(() => next.click())
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Rated 4.5 out of 5.')
})
