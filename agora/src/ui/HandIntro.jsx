// The gesture intro (Figma, BAP - Design, "Hand movements 1–4"): every time a
// person arrives in front of the screen (presence turns on), a drawn hand
// shows, one by one, what your hand can do. One title each, in this order
// (the designers asked to keep it). The drawn hand repeats the move until
// your hand has done it too; then the next one:
//
//   Move your hands            the hand follows yours; done: moved it around
//   Pinch to select            thumb and index tap together; done: a tap
//   Pinch and drag to rotate   pinched, it sweeps; done: a pinch that drags
//   Move closer to zoom        it comes towards you; done: hand nearer or further
//   Fist to drag               it closes and moves; done: a fist that moves
//
// It only starts once the camera sees their hand: "Raise your hand" waits until
// then, so we know they're paying attention. (A click starts it too, for testing
// with the mouse, and so does a hand tracker that doesn't work.)
//
// No skipping (a click does a step, for testing with the mouse; a hand tracker
// that fails lets the steps play on by themselves). It covers whatever is on
// screen (waiting or in a game) except the camera tiles, and takes no input
// meanwhile. The person leaving stops it; the next one gets it from the start.
//
// Animated with GSAP: timelines tween a `pose` (handPoses.js), and the
// hand is drawn from it on a canvas every tick, with a fading trail behind
// it, like the dotted ghost hands in the design.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGame } from '../state/GameState'
import { HANDS } from '../hands/config'
import { handInput, onHandEvent } from '../hands/handTracker'
import { BONES, FINGERTIPS, handPoints } from './handPoses'

const STEPS = [
  { id: 'live', title: 'Move your hands' },
  { id: 'pinch', title: 'Pinch to select' },
  { id: 'drag', title: 'Pinch and drag to rotate' },
  { id: 'zoom', title: 'Move closer to zoom' },
  { id: 'fist', title: 'Fist to drag' },
]

const HAND_MS = 500 // a hand must be in view this long to start (not an arm swinging by)

// The pace: calm, for people who have never used their hands like this.
const SPEED = 0.7 // of the movements below: 1 = as written, lower = slower
const READ = 0.5 // seconds to read the title before the hand moves
const HOLD = 0.4 // seconds the title stays (in blue) once you did it
const AGAIN = 0.8 // seconds between two repeats of the drawn move

// When a step counts as done (screen heights for the cursor).
const LIVE_TRAVEL = 0.6 // the cursor moved this far in all
const DRAG_MOVE = 0.15 // a pinch or a fist moved this far
const ZOOM_CHANGE = 0.3 // the hand looks this much bigger or smaller (past the zoom's dead zone)

const REST = { pinch: 0, fist: 0, x: 0, y: 0, scale: 1, tilt: 0, live: 0 }

// The hand's movements, one per step: a timeline on `pose`.
const MOTIONS = {
  // The drawn hand waves gently until yours shows up; then it's yours.
  live: (pose) => gsap.timeline().to(pose, { tilt: 0.12, duration: 0.55, ease: 'sine.inOut', yoyo: true, repeat: 3 }),
  pinch: (pose) =>
    gsap
      .timeline({ repeat: 1, repeatDelay: 0.15 })
      .to(pose, { pinch: 1, duration: 0.35, ease: 'power2.inOut' })
      .to(pose, { pinch: 0, duration: 0.35, ease: 'power2.inOut' }, '+=0.2'),
  drag: (pose) =>
    gsap
      .timeline()
      .to(pose, { pinch: 1, duration: 0.3, ease: 'power2.inOut' })
      .to(pose, { x: -1.4, tilt: -0.1, duration: 0.5, ease: 'sine.inOut' })
      .to(pose, { x: 1.4, tilt: 0.1, duration: 0.8, ease: 'sine.inOut' })
      .to(pose, { x: 0, tilt: 0, duration: 0.45, ease: 'sine.inOut' })
      .to(pose, { pinch: 0, duration: 0.3, ease: 'power2.inOut' }),
  zoom: (pose) =>
    gsap
      .timeline()
      .to(pose, { scale: 1.5, duration: 0.8, ease: 'power2.inOut' })
      .to(pose, { scale: 1, duration: 0.8, ease: 'power2.inOut' }, '+=0.2'),
  fist: (pose) =>
    gsap
      .timeline()
      .to(pose, { fist: 1, duration: 0.35, ease: 'power2.inOut' })
      .to(pose, { x: -1.3, y: 0.3, duration: 0.5, ease: 'sine.inOut' })
      .to(pose, { x: 1.3, y: -0.2, duration: 0.8, ease: 'sine.inOut' })
      .to(pose, { x: 0, y: 0, duration: 0.45, ease: 'sine.inOut' })
      .to(pose, { fist: 0, duration: 0.3, ease: 'power2.inOut' }),
}

const UNIT = 0.18 // one palm length, as a fraction of the canvas height
// The drawn hand reaches further up (fingers) than down (wrist): shift it so it
// looks centred in the canvas, in palm lengths.
const LIFT = 0.35
const TRAIL = 6 // ghost hands behind the hand
const TRAIL_EVERY = 0.06 // seconds between two ghosts
const CAMERA_ASPECT = 4 / 3 // the hand tracker's 640 × 480
const LIVE_RANGE = 2.6 // palm lengths the live hand can travel from the centre, each way

export function HandIntro() {
  const { here, setIntro } = useGame()
  // Arrivals so far, and the last one whose intro has run its course.
  const [arrivals, setArrivals] = useState(0)
  const [done, setDone] = useState(0)
  const was = useRef(here)
  useEffect(() => {
    if (here && !was.current) setArrivals((n) => n + 1)
    was.current = here
  }, [here])

  // The meeting (the brief) waits while this plays: tell GameState.
  const playing = here && arrivals !== done
  useEffect(() => setIntro(playing), [playing, setIntro])

  if (!playing) return null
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
    const pose = { pinch: 0, fist: 0, x: 0, y: 0, scale: 1, tilt: 0, live: 1 }
    const trail = []
    let mix = 0 // how much of the live hand shows (0…1)
    let sinceGhost = 0

    const draw = (time, deltaMs) => {
      const c = canvas.current
      if (!c) return
      const dt = deltaMs / 1000
      const w = c.clientWidth * devicePixelRatio
      const h = c.clientHeight * devicePixelRatio
      if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h })

      // Your own hand during the first step; else (and until it shows) the drawn one.
      const live = pose.live > 0 && handInput.present && handInput.hand ? liveHand() : null
      mix += ((live ? 1 : 0) - mix) * (1 - Math.exp(-dt * 6))
      let points = handPoints(pose)
      const weight = mix * pose.live
      if (live && weight > 0.001) points = points.map(([x, y], i) => [x + (live[i][0] - x) * weight, y + (live[i][1] - y) * weight])

      sinceGhost += dt
      if (sinceGhost > TRAIL_EVERY) {
        sinceGhost = 0
        trail.unshift(points)
        trail.length = Math.min(trail.length, TRAIL)
      }

      const ctx = c.getContext('2d')
      ctx.clearRect(0, 0, w, h)
      const unit = h * UNIT
      const toPx = ([x, y]) => [w / 2 + x * unit, h / 2 + (y + LIFT) * unit]
      for (let i = trail.length - 1; i > 0; i--) {
        const fade = 1 - i / (TRAIL + 1)
        drawHand(ctx, trail[i].map(toPx), unit, `rgba(237, 234, 228, ${0.14 * fade})`, `rgba(237, 234, 228, ${0.3 * fade})`)
      }
      drawHand(ctx, points.map(toPx), unit, '#9ec5ff', '#ffffff')
    }

    const titles = [...root.current.querySelectorAll('.hand-intro__title')]
    const waitTitle = titles.shift()
    const ctx = gsap.context(() => {}, root)
    const titleIn = (el) => gsap.fromTo(el, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' })
    const titleOut = { opacity: 0, y: -12, duration: 0.3, ease: 'power1.in' }

    // Waiting for a hand: the drawn one waves.
    let wave
    ctx.add(() => {
      gsap.from(root.current, { opacity: 0, duration: 0.5, ease: 'power1.out' })
      titleIn(waitTitle).delay(0.3)
      wave = gsap.to(pose, { tilt: 0.12, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1 })
    })

    // Then the steps, each until it's done.
    let step = -1
    let state = null // what the current step has seen so far
    let demo = null
    let waiting = false
    const next = () =>
      ctx.add(() => {
        step++
        if (step === STEPS.length) {
          gsap.to(root.current, { opacity: 0, duration: 0.5, ease: 'power1.in', onComplete: () => finish.current() })
          return
        }
        const { id } = STEPS[step]
        const g = handInput.gesture
        state = { gesture: g.id, size: handInput.present ? handInput.size : 0, travel: 0, last: null }
        titleIn(titles[step])
        // Without a working tracker the move plays once and the intro goes on.
        const broken = handInput.status === 'error'
        demo = gsap
          .timeline({ delay: READ, repeat: broken ? 0 : -1, repeatDelay: AGAIN, onComplete: complete })
          .add(MOTIONS[id](pose).timeScale(SPEED))
        if (id === 'live') pose.live = 1
        waiting = true
      })
    const complete = () => {
      if (!waiting) return
      waiting = false
      ctx.add(() => {
        demo.kill()
        gsap
          .timeline({ onComplete: next })
          .to(pose, { ...REST, duration: 0.35, ease: 'power1.inOut' }, 0)
          .to(titles[step], { color: '#9ec5ff', duration: 0.2 }, 0)
          .to(titles[step], titleOut, `+=${HOLD}`)
      })
    }

    // Did their hand just do what the current step shows?
    const did = (type) => {
      const g = handInput.gesture
      const s = state
      const moved = (kind) =>
        g.kind === kind && g.id > s.gesture && Math.hypot(handInput.cursor.x - g.start.x, handInput.cursor.y - g.start.y) >= DRAG_MOVE * innerHeight
      switch (STEPS[step].id) {
        case 'live': {
          if (type !== 'frame') return false
          if (!handInput.present) {
            s.last = null
            return false
          }
          const c = handInput.cursor
          if (s.last) s.travel += Math.hypot(c.x - s.last.x, c.y - s.last.y)
          s.last = { ...c }
          return s.travel >= LIVE_TRAVEL * innerHeight
        }
        case 'pinch':
          return type === 'tap' && g.kind === 'pinch'
        case 'drag':
          return moved('drag')
        case 'fist':
          return moved('grab')
        case 'zoom':
          if (!handInput.present || !handInput.size) return false
          s.size ||= handInput.size
          return Math.abs(Math.log(handInput.size / s.size)) >= Math.log(1 + ZOOM_CHANGE)
      }
    }

    gsap.ticker.add(draw)

    // Start once, when their hand has been in view for a moment.
    let started = false
    let seenAt = null
    const begin = () => {
      if (started) return complete() // a click does the step (testing with the mouse)
      started = true
      ctx.add(() => {
        wave.kill()
        gsap.to(waitTitle, { ...titleOut, onComplete: next })
      })
    }
    const check = () => {
      if (handInput.status === 'error') return begin()
      if (!handInput.present) seenAt = null
      else if (performance.now() - (seenAt ??= performance.now()) >= HAND_MS) begin()
    }
    const overlay = root.current
    overlay.addEventListener('pointerdown', begin)
    const off = onHandEvent((type) => {
      if (!started) return check()
      if (waiting && (handInput.status === 'error' || did(type))) complete()
    })
    check()

    return () => {
      off()
      overlay.removeEventListener('pointerdown', begin)
      gsap.ticker.remove(draw)
      ctx.revert()
    }
  }, [])

  return (
    <div ref={root} className="hand-intro" role="status">
      <canvas ref={canvas} className="hand-intro__hand" aria-hidden="true" />
      <div className="hand-intro__titles">
        <h2 className="hand-intro__title">Raise your hand</h2>
        {STEPS.map((step) => (
          <h2 key={step.id} className="hand-intro__title">
            {step.title}
          </h2>
        ))}
      </div>
    </div>
  )
}

// The tracked hand in the drawn hand's units: its shape around its palm
// centre in palm lengths, placed where it is in the camera's active area
// and a bit bigger the nearer it is (a first taste of the zoom).
function liveHand() {
  const hand = handInput.hand
  const centre = [0, 5, 9, 17].reduce((c, i) => [c[0] + hand[i].x / 4, c[1] + hand[i].y / 4], [0, 0])
  const palm = Math.hypot((hand[9].x - hand[0].x) * CAMERA_ASPECT, hand[9].y - hand[0].y) || 1
  const a = HANDS.activeArea
  const clamp = (v) => Math.min(1, Math.max(-1, v))
  const x = clamp(((centre[0] - a.left) / (a.right - a.left)) * 2 - 1) * LIVE_RANGE
  const y = clamp(((centre[1] - a.top) / (a.bottom - a.top)) * 2 - 1) * LIVE_RANGE * 0.6
  const scale = Math.min(1.6, Math.max(0.7, handInput.size / HANDS.zoom.homeSize))
  return hand.map((p) => [
    x + (((p.x - centre[0]) * CAMERA_ASPECT) / palm) * scale,
    y + ((p.y - centre[1]) / palm) * scale,
  ])
}

function drawHand(ctx, pts, unit, bone, joint) {
  ctx.lineWidth = Math.max(1, unit * 0.025)
  ctx.lineCap = 'round'
  ctx.strokeStyle = bone
  ctx.beginPath()
  for (const [a, b] of BONES) {
    ctx.moveTo(...pts[a])
    ctx.lineTo(...pts[b])
  }
  ctx.stroke()
  ctx.fillStyle = joint
  pts.forEach(([x, y], i) => {
    const r = unit * (i === 0 || FINGERTIPS.includes(i) ? 0.07 : 0.045)
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  })
}
