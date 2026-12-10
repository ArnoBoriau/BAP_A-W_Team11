// The gesture intro's hand, shared by the intro (HandIntro.jsx) and the idle
// reminder (HandReminder.jsx): the steps, their movements, and drawing the
// hand on a canvas. One timeline tweens a `pose` (handPoses.js), and the hand
// is drawn from it every tick, with a fading trail behind it, like the dotted
// ghost hands in the design.

import gsap from 'gsap'
import { HANDS } from '../hands/config'
import { handInput } from '../hands/handTracker'
import { BONES, FINGERTIPS, handPoints } from './handPoses'
import { PIXEL_RATIO } from '../pixelRatio'

export const STEPS = [
  { id: 'live', title: 'Move your hand' },
  { id: 'pinch', title: 'Pinch to choose' },
  { id: 'drag', title: 'Pinch and move to turn around' },
  { id: 'zoom', title: 'Come closer to look closer' },
  { id: 'fist', title: 'Make a fist to move along' },
]

// The pace: calm, for people who have never used their hands like this.
const SPEED = 0.7 // of the movements below: 1 = as written, lower = slower
const READ = 0.5 // seconds to read the title before the hand moves
const HOLD = 0.3 // seconds of rest after it moved

// The hand's movements, one per step: a timeline on `pose`.
const MOTIONS = {
  // The drawn hand waves gently until yours shows up; then it's yours.
  live: (pose) =>
    gsap
      .timeline()
      .to(pose, { tilt: 0.12, duration: 0.55, ease: 'sine.inOut', yoyo: true, repeat: 3 })
      .to(pose, { live: 0, tilt: 0, duration: 0.4, ease: 'power1.inOut' }),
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
// The drawn hand at rest: open, in the middle. `live` 1: the first step shows
// your own hand when the camera sees it.
export function restPose() {
  return { pinch: 0, fist: 0, x: 0, y: 0, scale: 1, tilt: 0, live: 1 }
}

// The five steps on `tl`, one after the other: each title comes in, the hand
// shows it, the title goes. `titles`: one element per step, in STEPS order.
export function addSteps(tl, titles, pose) {
  STEPS.forEach((step, i) => {
    tl.addLabel(step.id, '-=0.1')
    tl.fromTo(titles[i], { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, step.id)
    tl.add(MOTIONS[step.id](pose).timeScale(SPEED), `${step.id}+=${READ}`)
    tl.to(titles[i], { opacity: 0, y: -12, duration: 0.3, ease: 'power1.in' }, `>${HOLD}`)
  })
  return tl
}

// A gsap ticker function that draws `pose` on the canvas `getCanvas()`
// returns, with its trail; while `pose.live` is up, your own hand blends in.
export function handDrawer(getCanvas, pose) {
  const trail = []
  let mix = 0 // how much of the live hand shows (0…1)
  let sinceGhost = 0

  return (time, deltaMs) => {
    const c = getCanvas()
    if (!c) return
    const dt = deltaMs / 1000
    const w = Math.round(c.clientWidth * PIXEL_RATIO)
    const h = Math.round(c.clientHeight * PIXEL_RATIO)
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
