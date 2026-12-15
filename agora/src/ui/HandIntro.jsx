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
//
// Particles carry you in and out (Figma "Overgangen gebruiken tussen frames",
// 901:13164 → 901:13258; the particles: introParticles.js):
//   in   the meeting's two cameras break up into particles, they stream over
//        the screen in waves and come together into the hand; the drawn hand
//        fades in where they are. The camera tiles hide meanwhile, and come
//        back in their corner.
//   out  the drawn hand turns back into particles, they burst into waves, the
//        backdrop goes, the game shows, and they form what's next: the ring
//        under the house (rising from the bottom of the screen;
//        scene/ParticleRing.jsx), or the picker's material shape. That fades
//        in where they are.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { isFinished } from '../state/game'
import { handInput, onHandEvent } from '../hands/handTracker'
import { STEPS, addSteps, handDrawer, handOnScreen, restPose } from './handMotion'
import { layer } from './introParticles'
import { FADE_S, ringProjector } from '../scene/ring'
import { SLAB, SLAB_H, SLAB_W } from './slab'
import { Logo } from './Logo'
import effectsBackground from '../assets/hud/waiting/effects-background.svg'

const HAND_MS = 500 // a hand must be in view this long to start (not an arm swinging by)
// Coming in (seconds from the end of the meeting). The backdrop covers the
// screen at once, so the picker or the house never shows in between. The
// cameras glide back to their corner meanwhile (index.css .tile: 0.6 s delay
// + 0.9 s), hidden, so they don't cross the particles or the hand.
const IN = { waves: 0.7, tiles: 2.2, hand: 2.1, drawn: 3.6, drawnFor: 0.9 }
// Going out (seconds from the end of the last step).
const OUT = {
  burst: 0.7, // the particle hand holds this long once the drawn one has gone
  backdrop: 1.5,
  backdropFor: 0.8,
  sink: 1.7, // to the house: down to the bottom edge…
  ring: 2.3, // …up into the ring…
  ringShows: 3.5, // …and the 3D ring fades in where they are
  shape: 1.9, // to the picker: into the material shape…
  slabShows: 3.1, // …and the slab fades in where they are
}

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
    const store = useGame.getState
    const particles = layer()
    const pose = restPose()
    const draw = handDrawer(() => canvas.current, pose)
    const handCentre = () => {
      const pts = handOnScreen(canvas.current, pose)
      return [0, 5, 9, 17].reduce((c, k) => [c[0] + pts[k][0] / 4, c[1] + pts[k][1] / 4], [0, 0])
    }

    // In: the cameras, still in the middle where the meeting had them, turn to particles.
    const cams = [...document.querySelectorAll('.tile__cam')]
    particles.cameras(
      cams.map((cam) => cam.getBoundingClientRect()),
      cams.map((cam) => cam.querySelector('canvas')).filter(Boolean),
      { spawn: true },
    )
    store().setTransition('in')
    store().setRing(null) // the ring isn't there until the particles make it

    let start
    let ended = false
    const ctx = gsap.context((self) => {
      const [waitTitle, ...titles] = self.selector('.hand-intro__title')
      const drawn = self.selector('.hand-intro__hand, .hand-intro__dashes')
      gsap.delayedCall(IN.waves, () => particles.waves())
      gsap.delayedCall(IN.tiles, () => store().setTransition(null))
      gsap.delayedCall(IN.hand, () => particles.hand(handOnScreen(canvas.current, pose)))
      // The drawn hand where the particles made it, as they fade.
      gsap.delayedCall(IN.drawn, () => particles.fadeOut(IN.drawnFor * 1.5))
      gsap.from(drawn, { opacity: 0, duration: IN.drawnFor, ease: 'power1.inOut', delay: IN.drawn })
      // Waiting for a hand: the drawn one waves.
      const ask = gsap.fromTo(waitTitle, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', delay: IN.drawn + 0.4 })
      const wave = gsap.to(pose, { tilt: 0.12, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1 })

      // Then the steps, and out.
      const tl = gsap.timeline({ paused: true })
      start = () => {
        ask.kill()
        wave.kill()
        tl.play()
      }
      tl.to(waitTitle, { opacity: 0, y: -12, duration: 0.3, ease: 'power1.in' })
      addSteps(tl, titles, pose, self.selector('.hand-intro__dash'))
      tl.call(() => ctx.add(() => goOut(drawn)))
    }, root)
    gsap.ticker.add(draw)

    // Out: the drawn hand turns back into particles, they burst, and they form what's next.
    function goOut(drawn) {
      const s = store()
      store().setTransition('out')
      particles.hand(handOnScreen(canvas.current, pose), { spawn: true })
      gsap.to(drawn, { opacity: 0, duration: 0.35, ease: 'power1.in' })
      gsap.delayedCall(OUT.burst, () => particles.burst(...handCentre()))
      gsap.to(root.current.querySelector('.hand-intro__backdrop'), { opacity: 0, duration: OUT.backdropFor, ease: 'power1.inOut', delay: OUT.backdrop })

      const preview = document.querySelector('.pick__preview')
      const slab = preview?.querySelector('.pick__slab')
      if (s.role === 'placer' || isFinished(s.game)) {
        gsap.delayedCall(OUT.sink, () => particles.sink())
        gsap.delayedCall(OUT.ring, () => particles.follow(ringProjector, 'Platform'))
        gsap.delayedCall(OUT.ringShows, () => {
          store().setRing(performance.now())
          particles.fadeOut(FADE_S * 1.6)
        })
        gsap.delayedCall(OUT.ringShows + FADE_S + 0.2, end)
      } else if (slab) {
        // the slab isn't there until the particles make it
        gsap.set(preview, { opacity: 0 })
        gsap.delayedCall(OUT.shape, () => {
          const r = slab.getBoundingClientRect()
          particles.polygon(SLAB.map(([x, y]) => [r.left + (x / SLAB_W) * r.width, r.top + (y / SLAB_H) * r.height]), 'Material')
        })
        gsap.delayedCall(OUT.slabShows, () => particles.fadeOut(1.2))
        gsap.to(preview, { opacity: 1, duration: 0.8, ease: 'power1.inOut', delay: OUT.slabShows })
        gsap.delayedCall(OUT.slabShows + 1, end)
      } else {
        // the material is on its way already: nothing to land in
        gsap.delayedCall(OUT.shape, () => particles.fadeOut(0.8))
        gsap.delayedCall(OUT.shape + 1, end)
      }
    }
    function end() {
      if (ended) return
      ended = true
      finish.current()
    }

    // Start once, when their hand has been in view for a moment (and the drawn hand is there).
    let started = false
    let seenAt = null
    const shownAt = performance.now() + IN.drawn * 1000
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
    const late = setTimeout(check, IN.drawn * 1000 + 20) // a hand that was there already

    // Enter: done at once, whether it's waiting for a hand or playing.
    const skip = (e) => {
      if (e.key !== 'Enter' || e.repeat || e.target.closest?.('input, textarea')) return
      e.preventDefault() // not also a press on a focused button
      end()
    }
    window.addEventListener('keydown', skip)

    return () => {
      clearTimeout(late)
      off()
      window.removeEventListener('keydown', skip)
      overlay.removeEventListener('pointerdown', begin)
      gsap.ticker.remove(draw)
      ctx.revert()
      // Whatever happens next: the particles go, the cameras show, the ring
      // stands (it's made again with the next intro).
      particles.fadeOut(0.4)
      store().setTransition(null)
      if (store().ringAt === null) store().setRing(performance.now() - FADE_S * 1000)
    }
  }, [])

  return (
    <div ref={root} className="hand-intro" role="status">
      <div className="hand-intro__backdrop">
        <img className="hand-intro__markers" src={effectsBackground} alt="" />
        <Logo />
      </div>
      <div className="hand-intro__content">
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
    </div>
  )
}
