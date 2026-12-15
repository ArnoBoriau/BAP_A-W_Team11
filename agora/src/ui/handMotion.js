// The gesture intro's hand, shared by the intro (HandIntro.jsx) and the idle
// reminder (HandReminder.jsx): the steps, their movements, and drawing the
// hand on a canvas. One timeline tweens a `pose` (handPoses.js), and the hand
// is drawn from it every tick, with a fading trail behind it.
//
// Drawn as a tracked hand (Figma, BAP - Design, 815:2147) in the particles
// screen's look: clear bones, the joints as small rings, and the tracker's
// own boxes (particles/render/tracker.js drawBox) on what matters in each
// step: a large box with a label round the fingers that do the gesture (the
// fingertips, the pinching thumb and index, the curled fist), a medium one on
// the wrist, small ones on those fingertips, faint ones on a ghost hand. The
// boxes follow the points every frame, so in the first step they sit on your
// own fingertips; a new one flickers on like the tracker's.

import gsap from 'gsap'
import { HANDS } from '../hands/config'
import { handInput } from '../hands/handTracker'
import { BONES, FINGERTIPS, handPoints } from './handPoses'
import { PIXEL_RATIO } from '../pixelRatio'
import { COLOR, KINDS, drawBox } from '../particles/render/tracker'

export const STEPS = [
  { id: 'live', title: 'Move your hand' },
  { id: 'pinch', title: 'Pinch to select' },
  { id: 'drag', title: 'Pinch and move to rotate' },
  { id: 'zoom', title: 'Move closer to zoom' },
  { id: 'fist', title: 'Fist and move to drag' },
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

const UNIT = 0.22 // one palm length, as a fraction of the canvas height (about 300 px tall at 1080p, as in the design)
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
  return { pinch: 0, fist: 0, x: 0, y: 0, scale: 1, tilt: 0, live: 1, focus: 'wait' }
}

// What the focus boxes mark, per step. Each group: the points its box goes
// round, the points that get a small box, its smallest size (palm lengths),
// the tracker's kind of box, and the label on a large one.
const GROUPS = {
  tips: { box: [4, 8, 12, 16, 20], marks: [4, 8, 12, 16, 20], min: 0.5, kind: 'large', label: 'fingertips' },
  pinch: { box: [3, 4, 7, 8], marks: [4, 8], min: 0.55, kind: 'large', label: 'pinch' },
  fist: { box: [6, 8, 10, 12, 14, 16, 18, 20], marks: [8, 12, 16, 20], min: 0.5, kind: 'large', label: 'fist' },
  wrist: { box: [0], marks: [], min: 0.55, kind: 'medium' },
}
const FOCUS = {
  wait: ['tips', 'wrist'],
  live: ['tips', 'wrist'],
  // The designs (Figma 1003:63797, 63972, 64147, 64322) show the plain hand with its
  // trail for the gestures: no boxes on it.
  pinch: [],
  drag: [],
  zoom: [],
  fist: [],
}
const BLINK = 0.06 // a box flickers on, as the tracker's do
// A few loose dots round the hand, in palm lengths from its centre: the
// tracker's noise, kept quiet.
const DOTS = [[-1.05, -0.55], [-0.6, 0.15], [0.62, -1.6], [0.95, -0.25], [1.25, 0.25], [-0.85, 0.95], [0.45, 1.25], [-0.15, 1.45]]

// Where the drawn hand's 21 points are on the screen, in CSS px, for a pose
// on this canvas: the same placing as handDrawer's. The intro's particles
// form the hand there (introParticles.js).
export function handOnScreen(canvas, pose) {
  const r = canvas.getBoundingClientRect()
  const unit = r.height * UNIT
  return handPoints(pose).map(([x, y]) => [r.left + r.width / 2 + x * unit, r.top + r.height / 2 + (y + LIFT) * unit])
}

// The five steps on `tl`, one after the other: each title comes in, the hand
// shows it, the title goes. `titles`: one element per step, in STEPS order.
// `dashes`: optional, one element per step, lit (data-on) for the step that plays.
// shown: the first title is already up (it waited for a hand): no fade-in for it.
export function addSteps(tl, titles, pose, dashes = [], shown = false, onStep = null) {
  STEPS.forEach((step, i) => {
    tl.addLabel(step.id, '-=0.1')
    tl.set(pose, { focus: step.id }, step.id)
    if (onStep) tl.call(onStep, [i], step.id)
    dashes.forEach((dash, j) => tl.set(dash, { attr: { 'data-on': String(j === i) } }, step.id))
    if (shown && i === 0) tl.set(titles[i], { opacity: 1, y: 0 }, step.id)
    else tl.fromTo(titles[i], { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, step.id)
    tl.add(MOTIONS[step.id](pose).timeScale(SPEED), `${step.id}+=${READ}`)
    // the last title goes slowest: the hand turns to particles right after it
    tl.to(titles[i], { opacity: 0, y: -12, duration: i === STEPS.length - 1 ? 0.7 : 0.45, ease: 'sine.inOut' }, `>${HOLD}`)
  })
  return tl
}

// A gsap ticker function that draws `pose` on the canvas `getCanvas()`
// returns, with its trail; while `pose.live` is up, your own hand blends in.
export function handDrawer(getCanvas, pose) {
  const trail = []
  let mix = 0 // how much of the live hand shows (0…1)
  let sinceGhost = 0
  const shown = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, 0])) // each focus group's strength, 0…1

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
    const u = (h / c.clientHeight) * (innerHeight / 1080) // one px of the 1080p design, in canvas pixels
    const toPx = ([x, y]) => [w / 2 + x * unit, h / 2 + (y + LIFT) * unit]
    for (let i = trail.length - 1; i > 0; i--) {
      const fade = 1 - i / (TRAIL + 1)
      drawHand(ctx, trail[i].map(toPx), u, 0.3 * fade)
    }
    // One ghost a little behind gets faint boxes on its fingertips.
    const ghost = trail[Math.min(3, trail.length - 1)]
    if (ghost && ghost !== points) {
      ctx.globalAlpha = 0.35
      drawMarks(ctx, ghost.map(toPx), FINGERTIPS, u)
      ctx.globalAlpha = 1
    }

    const pts = points.map(toPx)
    drawHand(ctx, pts, u, 1)

    // The focus: each group eases in or out towards this step's; a new one flickers on.
    const wanted = FOCUS[pose.focus] ?? FOCUS.wait
    const ease = 1 - Math.exp(-dt * 5)
    for (const g in GROUPS) {
      shown[g] += ((wanted.includes(g) ? 1 : 0) - shown[g]) * ease
      const coming = wanted.includes(g) && shown[g] < 0.6
      if (shown[g] > 0.01 && !(coming && Math.floor(time / BLINK) % 2)) drawFocus(ctx, pts, GROUPS[g], unit, u, shown[g], time)
    }

    // The dots, round the palm.
    const centre = [0, 5, 9, 17].reduce((sum, i) => [sum[0] + points[i][0] / 4, sum[1] + points[i][1] / 4], [0, 0])
    const dot = 3 * u
    DOTS.forEach(([dx, dy], i) => {
      const [x, y] = toPx([centre[0] + dx, centre[1] + dy])
      ctx.fillStyle = `rgba(${COLOR}, ${0.3 + 0.3 * Math.sin(time * 1.3 + i * 1.7) ** 2})`
      ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot)
    })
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

// The hand at `alpha` (1: the hand itself, less: a ghost; u: one px of the
// 1080p design): the bones, every joint a small ring with a dot, the
// fingertips and wrist a bit bigger. Bolder than the tracker's boxes, which
// stay subtle around it.
function drawHand(ctx, pts, u, alpha) {
  ctx.lineWidth = 2 * u
  ctx.lineCap = 'round'
  ctx.strokeStyle = `rgba(158, 197, 255, ${0.85 * alpha})`
  ctx.beginPath()
  for (const [a, b] of BONES) {
    ctx.moveTo(...pts[a])
    ctx.lineTo(...pts[b])
  }
  ctx.stroke()
  ctx.lineWidth = 1.5 * u
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * alpha})`
  ctx.fillStyle = `rgba(14, 17, 17, ${alpha})` // the ring hides the bone behind it
  pts.forEach(([x, y], i) => {
    ctx.beginPath()
    ctx.arc(x, y, (i === 0 || FINGERTIPS.includes(i) ? 6.5 : 4.5) * u, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  })
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
  pts.forEach(([x, y], i) => {
    const r = (i === 0 || FINGERTIPS.includes(i) ? 2 : 1.5) * u
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  })
}

// The tracker's small boxes, centred on the points `marks`.
function drawMarks(ctx, pts, marks, u) {
  const size = 14 * u
  for (const i of marks) drawBox(ctx, pts[i][0] - size / 2, pts[i][1] - size / 2, size, size, KINDS.small, u)
}

// A focus group at `alpha`: a box (corner squares, as in the design) round its
// points, at least `min` palm lengths, and small boxes on its marks.
function drawFocus(ctx, pts, { box, marks, min }, unit, u, alpha) {
  const xs = box.map((i) => pts[i][0])
  const ys = box.map((i) => pts[i][1])
  const pad = unit * 0.14
  const half = (lo, hi) => Math.max((hi - lo) / 2 + pad, (min * unit) / 2)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const hw = half(Math.min(...xs), Math.max(...xs))
  const hh = half(Math.min(...ys), Math.max(...ys))
  ctx.globalAlpha = alpha
  // As in the design (Figma "Steps hand movements" 1003:63578): a plain white
  // box with a small square on each corner, no label.
  const [x, y, w, h] = [cx - hw, cy - hh, hw * 2, hh * 2]
  const corner = Math.max(6 * u, Math.min(w, h) * 0.07)
  ctx.lineWidth = 1.5 * u
  ctx.strokeStyle = `rgba(${COLOR}, 0.95)`
  ctx.fillStyle = `rgba(${COLOR}, 1)`
  ctx.strokeRect(x, y, w, h)
  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) ctx.fillRect(px - corner / 2, py - corner / 2, corner, corner)
  drawMarks(ctx, pts, marks, u)
  ctx.globalAlpha = 1
}
