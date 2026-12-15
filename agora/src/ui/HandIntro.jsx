// The gesture intro (Figma, BAP - Design, "Hand movements 1–4"): every time a
// person arrives in front of the screen (presence turns on), once they've met
// the other hall (or the computer) in the meeting, a drawn hand shows, one by
// one, what your hand can do. The game starts when it's over. One title each, in this order
// (the designers asked to keep it):
//
//   Move your hand                 the hand follows your own hand, live (its title is
//                                  up from the start and waits for a hand)
//   Pinch to select                thumb and index tap together, twice
//   Pinch and move to rotate       pinched, it sweeps left and right
//   Move closer to zoom            it comes towards you and back
//   Fist and move to drag          it closes and moves
//
// It only starts once the camera sees their hand: "Move your hand" waits until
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
import { FADE_S, ringBuilder } from '../scene/ring'
import { HOUSE_S } from '../scene/Room'
import { SLAB, SLAB_H, SLAB_W } from './slab'
import { Logo } from './Logo'
import effectsBackground from '../assets/hud/waiting/effects-background.svg'

const HAND_MS = 2000 // a hand must be in view this long for "Move your hand" to be done: straight on to "Pinch to select"
// Coming in (seconds from the end of the meeting). The backdrop covers the
// screen at once, so the picker or the house never shows in between. The
// cameras glide back to their corner meanwhile (index.css .tile: 0.6 s delay
// + 0.9 s), hidden, so they don't cross the particles or the hand.
const IN = { backdrop: 1, drawn: 1.2, drawnFor: 1.5 }
// Going out (seconds from the end of the last step).
const OUT = {
  burst: 0.7, // the particle hand holds this long once the drawn one has gone
  backdrop: 1.5,
  backdropFor: 0.8,
  shape: 1.9, // to the picker: into the material shape…
  slabShows: 3.1, // …and the slab fades in where they are
}

// Going out to the house (seconds from the end of the last step): the hand
// turns into particles the same way as for the picker; then they build the
// platform the house stands on, ring by ring from the middle (`grow`: ring →
// ring + growFor), the 3D platform takes over, and the house comes up out of
// it.
const OUT_HOUSE = { handGoes: 0.2, ring: 0.65, growFor: 3.0, backdrop: 1.0, backdropFor: 0.8, ringShows: 4.3, houseShows: 4.6 }

// Going out to the material picker (seconds from the end of the last step).
const OUT_PICKER = { handGoes: 0.2, shape: 0.65, backdrop: 1.0, backdropFor: 0.8, head: 1.3, cards: 1.45, slabShows: 2.0, detail: 2.3, send: 2.55, end: 3.1 }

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

    // In: the cameras glide up to their corner (index.css .tile) and stay in
    // view, the backdrop fades in, then the drawn hand fades in. No particles.
    store().setRing(null) // the ring isn't there until the particles make it
    store().update({ introStep: 0 })
    const toHouse = store().role === 'placer' || isFinished(store().game)
    if (toHouse) store().setHouse(Infinity) // …nor the house, until the platform is

    let start
    let ended = false
    const ctx = gsap.context((self) => {
      const titles = self.selector('.hand-intro__title')
      const drawn = self.selector('.hand-intro__hand, .hand-intro__dashes')
      // The meeting's screen is still there, opaque: the intro's backdrop (the
      // same markers, glow and logo) fades in over it, never a cut.
      gsap.from(self.selector('.hand-intro__backdrop'), { opacity: 0, duration: IN.backdrop, ease: 'power1.inOut' })
      // The drawn hand just fades in, softly, once the backdrop is there (its boxes flicker on as they do on the tracker).
      gsap.from(drawn, { opacity: 0, y: 14, duration: IN.drawnFor, ease: 'power2.out', delay: IN.drawn })
      // Waiting for a hand: "Move your hand" is up already, the drawn one waves.
      const ask = gsap.fromTo(titles[0], { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', delay: IN.drawn + 0.4 })
      const wave = gsap.to(pose, { tilt: 0.12, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1 })

      // Then the steps, and out.
      const tl = gsap.timeline({ paused: true })
      start = () => {
        ask.kill()
        wave.kill()
        tl.play()
      }
      addSteps(tl, titles, pose, self.selector('.hand-intro__dash'), true, (i) => store().update({ introStep: i }))
      tl.call(() => ctx.add(() => goOut(drawn)))
    }, root)
    gsap.ticker.add(draw)

    // Out: the drawn hand turns back into particles, they burst, and they form what's next.
    function goOut(drawn) {
      const s = store()
      store().setTransition('out')

      // To the material picker (the giver), in particles, no cuts and no bursts:
      //   the drawn hand turns into its particles (they come up over it, then it
      //   goes), and
      //   those particles simply flow from the hand's shape into the picker's
      //   middle shape, where the hand was. The backdrop dissolves into the
      //   picker's own meanwhile, the title and cards come up, the real shape
      //   fades in where the particles are, and the rest follows.
      const preview = document.querySelector('.pick__preview')
      const slab = preview?.querySelector('.pick__slab')
      if (!(s.role === 'placer' || isFinished(s.game)) && slab) {
        const T = OUT_PICKER
        const pick = (selector) => [...document.querySelectorAll(selector)]
        const rise = { opacity: 0, y: 24, duration: 0.9, ease: 'power2.out', clearProps: 'opacity,transform' }
        particles.hand(handOnScreen(canvas.current, pose), { spawn: true, fadeIn: true, label: null, loose: false }) // no tracker boxes, no loose particles round it
        // the particles come up over the drawn hand first, then the drawn one goes: never a dip in between
        gsap.to(drawn, { opacity: 0, duration: 0.7, ease: 'sine.inOut', delay: T.handGoes, overwrite: 'auto', immediateRender: false })
        gsap.to(root.current.querySelector('.hand-intro__backdrop'), { opacity: 0, duration: T.backdropFor, ease: 'power1.inOut', delay: T.backdrop })
        gsap.from(pick('.pick__head'), { ...rise, delay: T.head })
        gsap.from(pick('.pick__card'), { ...rise, y: 0, x: -36, stagger: 0.14, delay: T.cards })
        // the shape isn't there until the particles make it
        gsap.set(preview, { opacity: 0 })
        gsap.delayedCall(T.shape, () => {
          const r = slab.getBoundingClientRect()
          particles.polygon(SLAB.map(([x, y]) => [r.left + (x / SLAB_W) * r.width, r.top + (y / SLAB_H) * r.height]), null)
        })
        gsap.delayedCall(T.slabShows, () => particles.fadeOut(1.6))
        gsap.to(preview, { opacity: 1, duration: 1.1, ease: 'power1.inOut', delay: T.slabShows, clearProps: 'opacity' })
        gsap.from(pick('.pick__detail'), { opacity: 0, duration: 1, ease: 'power1.out', clearProps: 'opacity', delay: T.detail })
        gsap.from(pick('.pick__send'), { ...rise, delay: T.send })
        gsap.delayedCall(T.end, end)
        return
      }

      // To the house (the placer, or the finished one), the same way: the drawn
      // hand turns into its particles, which flow on from the hand's shape into
      // the platform the house stands on (ring.js), building it where it is on
      // the screen; the 3D platform fades in where they are as they fade out.
      if (s.role === 'placer' || isFinished(s.game)) {
        const T = OUT_HOUSE
        particles.hand(handOnScreen(canvas.current, pose), { spawn: true, fadeIn: true, label: null, loose: false })
        gsap.to(drawn, { opacity: 0, duration: 0.7, ease: 'sine.inOut', delay: T.handGoes, overwrite: 'auto', immediateRender: false })
        gsap.to(root.current.querySelector('.hand-intro__backdrop'), { opacity: 0, duration: T.backdropFor, ease: 'power1.inOut', delay: T.backdrop })
        gsap.delayedCall(T.ring, () => particles.grow(ringBuilder, null, T.growFor))
        gsap.delayedCall(T.ringShows, () => {
          store().setRing(performance.now())
          particles.fadeOut(FADE_S * 1.6)
        })
        // the house isn't there until the platform is
        gsap.delayedCall(T.houseShows, () => store().setHouse(performance.now()))
        gsap.delayedCall(T.houseShows + HOUSE_S, end) // it's yours once it's all there
        return
      }
      particles.hand(handOnScreen(canvas.current, pose), { spawn: true })
      gsap.to(drawn, { opacity: 0, duration: 0.35, ease: 'power1.in' })
      gsap.delayedCall(OUT.burst, () => particles.burst(...handCentre()))
      gsap.to(root.current.querySelector('.hand-intro__backdrop'), { opacity: 0, duration: OUT.backdropFor, ease: 'power1.inOut', delay: OUT.backdrop })

      if (slab) {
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
      // not asked for yet (skipped): it's there at once. Once it has started to come up, it carries on.
      if (store().houseAt > performance.now()) store().setHouse(0)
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
