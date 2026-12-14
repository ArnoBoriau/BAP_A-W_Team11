// The gesture intro (Figma, BAP - Design, "Hand movements 1–4"): every time a
// person arrives in front of the screen (presence turns on), once they've met
// the other hall (or the computer) in the meeting, a drawn hand shows, one by
// one, what your hand can do. The game starts when it's over. One title each, in this order
// (the designers asked to keep it):
//
//   Move your hand                 the hand follows your own hand, live
//   Pinch to choose                thumb and index tap together, twice
//   Pinch and move to turn around  pinched, it sweeps left and right
//   Come closer to look closer     it comes towards you and back
//   Make a fist to move along      it closes and moves
//
// It only starts once the camera sees their hand: "Raise your hand" waits until
// then, so we know they're paying attention. (A click starts it too, for testing
// with the mouse, and so does a hand tracker that doesn't work.)
//
// About 22 s (see SPEED). Enter skips it (for us, opening the screens again
// and again; visitors have no keyboard). It covers whatever is on screen (waiting or in a
// game) except the camera tiles, and takes no input meanwhile. The person
// leaving stops it; the next one gets it from the start.
//
// The hand and its movements: handMotion.js. The look: Figma 815:2147 (the
// design's backdrop and logo, the title in Michroma, a dash per step under it).

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { handInput, onHandEvent } from '../hands/handTracker'
import { STEPS, addSteps, handDrawer, restPose } from './handMotion'
import { Logo } from './Logo'

const HAND_MS = 500 // a hand must be in view this long to start (not an arm swinging by)
// After the meeting the cameras glide back to the corner (index.css .tile:
// 0.6 s delay + 0.9 s). The intro's backdrop covers the screen at once (so the
// picker or the house never shows between the meeting and the intro), but the
// hand and its title wait until the cameras are there, so they don't cross it.
const TILES_BACK_S = 1.6

export function HandIntro() {
  const { here, together, brief, setIntro } = useGame(useShallow((s) => ({ here: s.here, together: s.together, brief: s.brief, setIntro: s.setIntro })))
  // Arrivals so far, and the last one whose intro has run its course.
  const [arrivals, setArrivals] = useState(0)
  const [done, setDone] = useState(0)
  const was = useRef(here)
  useEffect(() => {
    if (here && !was.current) setArrivals((n) => n + 1)
    was.current = here
  }, [here])

  // Still to come for this arrival: the game waits for it (store.js).
  const due = here && arrivals !== done
  useEffect(() => setIntro(due), [due, setIntro])

  // It plays once the meeting is over (both halls here, the brief gone).
  if (!due || !together || brief) return null
  return <Sequence key={arrivals} onDone={() => setDone(arrivals)} />
}

function Sequence({ onDone }) {
  const root = useRef(null)
  const canvas = useRef(null)
  // The parent passes a new onDone every render: don't restart for that.
  const finish = useRef(onDone)
  useEffect(() => {
    finish.current = onDone
  })

  useLayoutEffect(() => {
    const pose = restPose()
    const draw = handDrawer(() => canvas.current, pose)

    let start
    const ctx = gsap.context((self) => {
      const [waitTitle, ...titles] = self.selector('.hand-intro__title')
      // Straight over the meeting's screen as it fades (the same black), the
      // hand and the dashes once the cameras are back in their corner.
      gsap.from(self.selector('.hand-intro__hand, .hand-intro__dashes'), { opacity: 0, duration: 0.5, ease: 'power1.out', delay: TILES_BACK_S })
      // Waiting for a hand: the drawn one waves.
      const ask = gsap.fromTo(waitTitle, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', delay: TILES_BACK_S + 0.3 })
      const wave = gsap.to(pose, { tilt: 0.12, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1 })

      // Then the steps.
      const tl = gsap.timeline({ paused: true, onComplete: () => finish.current() })
      start = () => {
        ask.kill()
        wave.kill()
        tl.play()
      }
      tl.to(waitTitle, { opacity: 0, y: -12, duration: 0.3, ease: 'power1.in' })
      addSteps(tl, titles, pose, self.selector('.hand-intro__dash'))
      tl.to(root.current, { opacity: 0, duration: 0.5, ease: 'power1.in' }, '-=0.1')
    }, root)
    gsap.ticker.add(draw)

    // Start once, when their hand has been in view for a moment.
    let started = false
    let seenAt = null
    const shownAt = performance.now() + TILES_BACK_S * 1000
    const begin = () => {
      if (started || performance.now() < shownAt) return
      started = true
      start()
    }
    const check = () => {
      if (handInput.status === 'error') return begin()
      if (!handInput.present) seenAt = null
      else if (performance.now() - (seenAt ??= performance.now()) >= HAND_MS) begin()
    }
    const overlay = root.current
    overlay.addEventListener('pointerdown', begin)
    const off = onHandEvent(check)
    check()
    const late = setTimeout(check, TILES_BACK_S * 1000 + 20) // a hand that was there already

    // Enter: done at once, whether it's waiting for a hand or playing.
    const skip = (e) => {
      if (e.key !== 'Enter' || e.repeat || e.target.closest?.('input, textarea')) return
      e.preventDefault() // not also a press on a focused button
      finish.current()
    }
    window.addEventListener('keydown', skip)

    return () => {
      clearTimeout(late)
      off()
      window.removeEventListener('keydown', skip)
      overlay.removeEventListener('pointerdown', begin)
      gsap.ticker.remove(draw)
      ctx.revert()
    }
  }, [])

  return (
    <div ref={root} className="hand-intro" role="status">
      <Logo />
      <canvas ref={canvas} className="hand-intro__hand" aria-hidden="true" />
      <div className="hand-intro__titles">
        <h2 className="hand-intro__title">Raise a hand to step in</h2>
        {STEPS.map((step) => (
          <h2 key={step.id} className="hand-intro__title">
            {step.title}
          </h2>
        ))}
      </div>
      <div className="hand-intro__dashes" aria-hidden="true">
        {STEPS.map((step) => (
          <i key={step.id} className="hand-intro__dash" />
        ))}
      </div>
    </div>
  )
}
