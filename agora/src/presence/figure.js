// Turns 17 joint positions into an abstract, faceless figure: a round head,
// a soft torso and rounded limbs, drawn solid and then blurred into a glow.
// You can read posture, nodding, waving, leaning in — not who it is.
// With the hand tracker's 21 points (src/hands/), the hand at the end of the
// arm gets a palm and five fingers, so a wave, a point or a pinch shows too.
// Both trackers read the same webcam, mirrored the same way, so the hand
// lands on the wrist. Only that hand, the one that plays (pinches, drags),
// lights up: soft and grainy like the silhouette (presence/ghost.js), but
// bright (HAND_COLOR) with a strong glow, so you see at a glance which hand
// is active. The other hand stays body blue: the silhouette is calmed down
// around both wrists (handRegions → ghost.draw's `quiet`), so the bright one
// is the only light hand. A bit larger than life (HAND_SCALE, grown from the
// wrist so it stays attached).

import { KEYPOINTS } from './tracking'
import { createTrackerBoxes } from './trackerBoxes'
import { addGrain } from './grain'
import { PIXEL_RATIO } from '../pixelRatio'

const MIN_CONF = 0.3
const FOLLOW = 12 // how fast the drawn figure catches up with the tracked one (1/s)
const HAND_POINTS = 21
// MediaPipe's hand: thumb 1-4, index 5-8, middle 9-12, ring 13-16, pinky 17-20.
const FINGERS = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]
const PALM = [0, 1, 5, 9, 13, 17]
const HAND_COLOR = '#e2edff'
const HAND_SCALE = 1.3
const FADE = 4 // how fast joints fade in/out (1/s)

const NOSE = 0
const FACE = [0, 1, 2, 3, 4]
const [LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA] = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]

export function createFigure() {
  const boxes = createTrackerBoxes()
  const pos = new Float32Array(KEYPOINTS * 2)
  const conf = new Float32Array(KEYPOINTS)
  let seen = false
  let aspect = 4 / 3
  const layer = document.createElement('canvas')
  const handLayer = document.createElement('canvas')
  const hand = new Float32Array(HAND_POINTS * 2) // x, y per point (0…1, mirrored)
  let handConf = 0

  // Ease the drawn figure towards the latest pose: hides tracking jitter
  // and the 20 fps of the link. `handPoints`: [x, y] × 21 (flat), or null.
  function update(points, pointsAspect, dt, handPoints = null) {
    if (pointsAspect) aspect = pointsAspect
    const follow = 1 - Math.exp(-dt * FOLLOW)
    const fade = 1 - Math.exp(-dt * FADE)
    for (let i = 0; i < KEYPOINTS; i++) {
      const c = points ? points[i * 3 + 2] : 0
      if (points && c >= MIN_CONF) {
        const x = points[i * 3]
        const y = points[i * 3 + 1]
        // A joint that just appeared jumps in place instead of flying in.
        const jump = !seen || conf[i] < 0.05
        pos[i * 2] = jump ? x : pos[i * 2] + (x - pos[i * 2]) * follow
        pos[i * 2 + 1] = jump ? y : pos[i * 2 + 1] + (y - pos[i * 2 + 1]) * follow
      }
      conf[i] += ((points && c >= MIN_CONF ? 1 : 0) - conf[i]) * fade
    }
    if (points) seen = true

    if (handPoints) {
      const jump = handConf < 0.05
      for (let i = 0; i < HAND_POINTS * 2; i++) hand[i] = jump ? handPoints[i] : hand[i] + (handPoints[i] - hand[i]) * follow
    }
    handConf += ((handPoints ? 1 : 0) - handConf) * fade
  }

  // How much of a person is visible right now (0…1), used for the fade.
  function presence() {
    return Math.max(conf[LS], conf[RS], conf[NOSE])
  }

  // body: false → no body shapes (the silhouette from presence/ghost.js takes
  // their place); under(ctx): drawn over the background, under the hand.
  function draw(canvas, { color, background, idle = 0, time = 0, body = true, under = null, trackerBoxes = true }) {
    const ctx = fit(canvas)
    const { width: w, height: h } = canvas
    ctx.globalAlpha = 1
    ctx.filter = 'none'
    ctx.fillStyle = background
    ctx.fillRect(0, 0, w, h)

    // Nobody in view: a slow breathing dot, so the tile never looks broken.
    if (idle > 0) {
      const r = Math.min(w, h) * (0.1 + 0.015 * Math.sin(time * 1.6))
      ctx.globalAlpha = idle * 0.35
      ctx.filter = `blur(${r * 0.5}px)`
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.filter = 'none'
      ctx.globalAlpha = 1
    }
    under?.(ctx)

    const alpha = presence()
    if (alpha < 0.02) {
      boxes.draw(ctx, { hand: null }, 0)
      return
    }

    // Camera frame → tile: "cover", like a video call.
    const s = Math.max(w / aspect, h)
    const P = (i) => [w / 2 + (pos[i * 2] - 0.5) * aspect * s, h / 2 + (pos[i * 2 + 1] - 0.5) * s]
    const ok = (i) => conf[i] > 0.5
    const unit = bodyUnit(P, ok, h)

    if (body) {
      // 1. the body as solid shapes on a separate layer (overlaps don't add up)
      layer.width = w
      layer.height = h
      const g = layer.getContext('2d')
      g.fillStyle = g.strokeStyle = color
      g.lineCap = g.lineJoin = 'round'
      shapeBody(g, P, ok, unit)

      // 2. that layer onto the tile twice: a wide glow, then a softened core.
      ctx.globalAlpha = alpha * 0.55
      ctx.filter = `blur(${unit * 0.35}px)`
      ctx.drawImage(layer, 0, 0)
      ctx.globalAlpha = alpha
      ctx.filter = `blur(${unit * 0.09 + 1}px)`
      ctx.drawImage(layer, 0, 0)
    }

    // 3. the active hand on top, on its own: bright, glowing, grainy
    let handBox = null
    if (handConf > 0.5) {
      const at = (i) => [w / 2 + (hand[i * 2] - 0.5) * aspect * s, h / 2 + (hand[i * 2 + 1] - 0.5) * s]
      const wrist = at(0)
      const H = (i) => {
        const [x, y] = at(i)
        return [wrist[0] + (x - wrist[0]) * HAND_SCALE, wrist[1] + (y - wrist[1]) * HAND_SCALE]
      }
      handLayer.width = w
      handLayer.height = h
      const hg = handLayer.getContext('2d')
      hg.fillStyle = hg.strokeStyle = HAND_COLOR
      hg.lineCap = hg.lineJoin = 'round'
      shapeHand(hg, H)
      addGrain(hg, w, h)
      const size = dist(H(0), H(9))
      handBox = boxAround(H)
      ctx.globalAlpha = alpha * 0.8
      ctx.filter = `blur(${size * 0.5}px)`
      ctx.drawImage(handLayer, 0, 0)
      ctx.globalAlpha = alpha
      ctx.filter = `blur(${size * 0.05 + 0.75}px)`
      ctx.drawImage(handLayer, 0, 0)
    }
    ctx.filter = 'none'
    ctx.globalAlpha = 1

    // 4. what a computer would see: boxes round the active hand
    if (trackerBoxes) {
      // other parts the small boxes may sit on: face, shoulders, elbows, wrists
      const spots = {}
      for (const i of [NOSE, 1, 2, LS, RS, LE, RE]) if (ok(i)) spots[i] = P(i)
      // the hand when it's in view, otherwise the head (and the body below it)
      const person = handBox ? { head: null, body: null } : trackerGeometry(P, ok, unit)
      boxes.draw(ctx, { hand: handBox ?? person.head, body: person.body, spots }, handBox || person.head ? alpha : 0, canvas.width / (canvas.clientWidth || canvas.width))
    }
  }

  // Where the hands are, in camera units (x, y: 0…1 of the frame; r: as a
  // share of its height), for the silhouette to calm down: the active hand
  // (the tracked one, drawn bright on top) and the other one (stays body blue).
  function handRegions() {
    const regions = []
    const wrists = [LW, RW].filter((i) => conf[i] > 0.5)
    const tracked = handConf > 0.5
    // the tracked hand: its own size; the other hand: about as big
    const size = tracked ? Math.hypot((hand[0] - hand[18]) * aspect, hand[1] - hand[19]) : 0.06
    const r = Math.max(size * 2.2, 0.08)
    if (tracked) {
      regions.push({ x: hand[0] + (hand[18] - hand[0]) * 0.5, y: hand[1] + (hand[19] - hand[1]) * 0.5, r })
    }
    // the wrist that isn't the tracked hand's (the one furthest from it)
    const far = wrists
      .map((i) => ({ i, d: tracked ? Math.hypot(pos[i * 2] - hand[0], pos[i * 2 + 1] - hand[1]) : Infinity }))
      .filter(({ d }) => d > r)
    for (const { i } of far) regions.push({ x: pos[i * 2], y: pos[i * 2 + 1], r })
    return regions
  }

  return { update, draw, presence, handRegions }
}

// The box round the hand (px): all 21 points, with some air, never tiny.
function boxAround(H) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < HAND_POINTS; i++) {
    const [x, y] = H(i)
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  const size = Math.max(x1 - x0, y1 - y0)
  const pad = size * 0.2
  const w = Math.max(x1 - x0 + pad * 2, size * 0.8)
  const h = Math.max(y1 - y0 + pad * 2, size * 0.8)
  return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h }
}

// The head box and the body box (px) the tracker boxes go round when no hand
// is in view (Figma "Camera" 1003:63403: the body box is wider and a gap
// below the head box).
function trackerGeometry(P, ok, unit) {
  let cx
  let cy
  let width
  if (ok(NOSE)) [cx, cy] = P(NOSE)
  else if (ok(1) && ok(2)) [cx, cy] = mix(P(1), P(2))
  else return { head: null, body: null }
  if (ok(3) && ok(4)) width = dist(P(3), P(4)) * 1.25
  else if (ok(1) && ok(2)) width = dist(P(1), P(2)) * 3
  else width = unit * 0.55
  width = Math.max(width, unit * 0.4)
  const height = width * 1.6
  const head = { x: cx - width / 2, y: cy - height * 0.5, w: width, h: height }
  let body = null
  if (ok(LS) && ok(RS)) {
    const [mx] = mix(P(LS), P(RS))
    const w = Math.max(unit * 1.7, width * 2.2)
    body = { x: mx - w / 2, y: head.y + head.h + height * 0.3, w, h: w * 0.72 }
  }
  return { head, body }
}

// Shoulder width in px: the yardstick for every other size, so the figure
// scales with how close the person stands.
function bodyUnit(P, ok, h) {
  if (ok(LS) && ok(RS)) return Math.max(dist(P(LS), P(RS)), h * 0.08)
  if (ok(3) && ok(4)) return dist(P(3), P(4)) * 2.4
  if (ok(1) && ok(2)) return dist(P(1), P(2)) * 4.5
  return h * 0.3
}

function shapeBody(g, P, ok, unit) {
  const shoulders = ok(LS) && ok(RS)

  // torso: shoulders to hips, or straight down when the hips are out of frame
  if (shoulders) {
    const [ls, rs] = [P(LS), P(RS)]
    const hips = ok(LH) && ok(RH)
    const down = unit * 1.5
    const lh = hips ? P(LH) : [ls[0] + unit * 0.08, ls[1] + down]
    const rh = hips ? P(RH) : [rs[0] - unit * 0.08, rs[1] + down]
    g.lineWidth = unit * 0.3
    g.beginPath()
    g.moveTo(...ls)
    g.lineTo(...rs)
    g.lineTo(...rh)
    g.lineTo(...lh)
    g.closePath()
    g.fill()
    g.stroke()
  }

  // head: one round shape, placed on the face points (never the face itself)
  const face = FACE.filter(ok).map(P)
  if (face.length) {
    const cx = face.reduce((a, p) => a + p[0], 0) / face.length
    const cy = face.reduce((a, p) => a + p[1], 0) / face.length - unit * 0.06
    if (shoulders) {
      const mid = mix(P(LS), P(RS))
      limb(g, mid, [cx, cy], unit * 0.26) // neck
    }
    g.beginPath()
    g.ellipse(cx, cy, unit * 0.27, unit * 0.33, 0, 0, Math.PI * 2)
    g.fill()
  }

  // arms and legs
  const chain = (a, b, c, wAB, wBC) => {
    if (!ok(a) || !ok(b)) return
    limb(g, P(a), P(b), unit * wAB)
    if (ok(c)) limb(g, P(b), P(c), unit * wBC)
  }
  chain(LS, LE, LW, 0.22, 0.18)
  chain(RS, RE, RW, 0.22, 0.18)
  chain(LH, LK, LA, 0.28, 0.22)
  chain(RH, RK, RA, 0.28, 0.22)
  for (const wrist of [LW, RW]) {
    if (!ok(wrist)) continue
    g.beginPath()
    g.arc(...P(wrist), unit * 0.13, 0, Math.PI * 2)
    g.fill()
  }
}

// A palm and five rounded fingers, sized by the hand itself (wrist to the
// middle finger's knuckle), so it fits however close the person stands.
function shapeHand(g, H) {
  const size = dist(H(0), H(9))
  g.lineWidth = size * 0.3
  g.beginPath()
  PALM.forEach((i, n) => (n ? g.lineTo(...H(i)) : g.moveTo(...H(i))))
  g.closePath()
  g.fill()
  g.stroke() // rounds the palm's corners
  g.lineWidth = size * 0.22
  for (const finger of FINGERS) {
    g.beginPath()
    finger.forEach((i, n) => (n ? g.lineTo(...H(i)) : g.moveTo(...H(i))))
    g.stroke()
  }
}

function limb(g, a, b, width) {
  g.lineWidth = width
  g.beginPath()
  g.moveTo(...a)
  g.lineTo(...b)
  g.stroke()
}

// Size the canvas to its box (at PIXEL_RATIO); returns its 2D context.
// (Also used by computerFace.js.)
export function fit(canvas) {
  const dpr = PIXEL_RATIO
  const w = Math.round(canvas.clientWidth * dpr)
  const h = Math.round(canvas.clientHeight * dpr)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  return canvas.getContext('2d')
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const mix = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
