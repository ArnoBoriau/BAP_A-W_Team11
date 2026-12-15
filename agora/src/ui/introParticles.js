// The particles of the start (Figma "Overgangen gebruiken tussen frames"
// 901:13164 → 901:13258): one layer of particles that carries you from the
// pulse to the game, every step a shape they form:
//
//   the pulse's rings → the meeting's two cameras        (WaitingScreen.jsx)
//   the cameras → waves over the screen → the hand        (HandIntro.jsx)
//   the hand → bursts into waves → the ring under the house (scene/ParticleRing.jsx)
//                               or the picker's material shape
//
// Each time the particles really form the next thing, then the thing itself
// (the camera tiles, the drawn hand, the 3D ring, the slab) fades in where
// they are while they fade out: it's made of them.
//
// The same look as the particles screens (particles/render/canvas.js): square
// pixels on a grid of ROWS, white for the particles, light blue for their
// trails, and the tracker's boxes over them (particles/render/tracker.js).
// The movement is simpler than a material's swarm: every particle has a
// target, a spring pulls it there, a slow current pushes it about. A stage
// only sets the targets, how tight the spring is, and how visible it all is.
//
// One canvas (ParticleLayer.jsx), over the waiting screen and the intro, under
// the camera tiles; see-through. layer() gives its controls from anywhere
// (a no-op until it's there). Positions are in screen heights (y 0…1, x
// 0…width / height), like the swarm's; the stages take CSS px.

import { ROWS } from '../particles/render/swarm'
import { COLORS } from '../particles/render/canvas'
import { createTracker } from '../particles/render/tracker'
import { createNoise } from '../particles/engine/random'
import { BONES } from './handPoses'
import { PIXEL_RATIO } from '../pixelRatio'

const COUNT = 2200
const LEVELS = 6 // brightness steps, one path each (as canvas.js)
const DARK = 0.06 // less lit than this isn't drawn
const TRAIL = 0.2 // seconds a pixel glows on after a particle passed
const TAU = Math.PI * 2
// Spring (1/s²) and damping (1/s).
const SPRINGS = { tight: [40, 10], flow: [7, 3.2], loose: [2.2, 1.4] }
const BANDS = 7 // the waves

const noise = createNoise(23)
const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`

let current = null
const NOOP = new Proxy({}, { get: () => () => {} })
// The layer's controls, or nothing that does anything while it isn't there.
export const layer = () => current ?? NOOP

export function attachParticles(canvas) {
  current = createIntroParticles(canvas)
  return () => {
    current.dispose()
    current = null
  }
}

function createIntroParticles(canvas) {
  const ctx = canvas.getContext('2d')
  const xs = new Float32Array(COUNT)
  const ys = new Float32Array(COUNT)
  const vx = new Float32Array(COUNT)
  const vy = new Float32Array(COUNT)
  const tx = new Float32Array(COUNT)
  const ty = new Float32Array(COUNT)
  // Fixed per particle: random 0…1s (size, colour, place in a shape), its wave.
  const seed = Float32Array.from({ length: COUNT }, Math.random)
  const along = Float32Array.from({ length: COUNT }, Math.random)
  const band = Uint8Array.from({ length: COUNT }, (_, i) => i % BANDS)

  // What the tracker looks at (it reads these fields every frame).
  const swarm = { recipe: { seed: 5, material: { label: '' } }, xs, ys, count: COUNT, cols: 0, white: null, blue: null }
  let tracker = null

  let W = 0
  let H = 0
  let aspect = 1
  let stage = { spring: 'flow', current: 0.2, opacity: 0, fade: 0.3, target: null, at: 0 }
  let shown = 0 // how visible, easing to stage.opacity
  let raf = 0
  let last = 0

  function resize() {
    W = innerWidth
    H = innerHeight
    aspect = W / H
    canvas.width = Math.round(W * PIXEL_RATIO)
    canvas.height = Math.round(H * PIXEL_RATIO)
    ctx.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0)
    swarm.cols = Math.ceil(aspect * ROWS)
    swarm.white = new Float32Array(swarm.cols * ROWS)
    swarm.blue = new Float32Array(swarm.cols * ROWS)
  }

  const clock = () => performance.now() / 1000
  const snap = (v) => (Math.floor(v * ROWS) + 0.5) / ROWS // the middle of a pixel of the grid

  // A new stage. label: the tracker's boxes name what they see (null: no boxes).
  function set(next) {
    stage = { spring: 'flow', current: 0.2, opacity: 1, fade: 0.25, target: null, before: null, ...next, at: clock() }
    if (next.label) {
      swarm.recipe = { seed: Math.floor(Math.random() * 1e6), material: { label: next.label } }
      tracker = createTracker(swarm, clock())
    } else tracker = null
    wake()
  }

  // Fixed targets, from pick(i) → [x, y] in CSS px. spawn: the particles are
  // there already (they appear in the shape) instead of flying to it.
  function fix(pick, spawn) {
    for (let i = 0; i < COUNT; i++) {
      const [x, y] = pick(i)
      tx[i] = x / H
      ty[i] = y / H
      if (spawn) {
        xs[i] = tx[i]
        ys[i] = ty[i]
        vx[i] = vy[i] = 0
      }
    }
    if (spawn) {
      swarm.white.fill(0)
      swarm.blue.fill(0)
    }
  }

  // --- the shapes -------------------------------------------------------------

  // The pulse: its rings round (x, y), turning, out to `radius`. Appears there.
  function pulse(x, y, radius) {
    const rings = [0.12, 0.25, 0.38, 0.5, 0.63, 0.78, 1]
    const ringAt = (i, t) => {
      const k = i % rings.length
      const a = along[i] * TAU + t * (k % 2 ? 0.35 : -0.25)
      const r = radius * rings[k] * (1 + (seed[i] - 0.5) * 0.04)
      return [x + Math.cos(a) * r, y + Math.sin(a) * r]
    }
    fix((i) => ringAt(i, clock()), true)
    set({
      spring: 'tight',
      current: 0.03,
      fade: 0.3,
      label: 'Visitor',
      target: (i, t) => {
        const [px, py] = ringAt(i, t)
        tx[i] = px / H
        ty[i] = py / H
      },
    })
    shown = 0 // fades in as the pulse fades out
  }

  // Cameras: rects in CSS px, each filled with particles on the grid, its
  // edge drawn, more where the camera's picture is light (`images`, the
  // tiles' canvases, if they can be read).
  function cameras(rects, images = [], { spawn = false, fadeIn = false } = {}) {
    const looks = images.map(readable)
    const areas = rects.map((r) => r.width * r.height)
    const total = areas.reduce((a, b) => a + b, 0) || 1
    const owner = new Uint8Array(COUNT)
    let n = 0
    rects.forEach((r, k) => {
      const share = k === rects.length - 1 ? COUNT - n : Math.round((COUNT * areas[k]) / total)
      owner.fill(k, n, n + share)
      n += share
    })
    fix((i) => {
      const k = owner[i]
      const r = rects[k]
      let u
      let v
      if (seed[i] < 0.24) {
        // on the frame
        const p = along[i] * 2 * (r.width + r.height)
        ;[u, v] = p < r.width ? [p, 0] : p < r.width + r.height ? [r.width, p - r.width] : p < 2 * r.width + r.height ? [p - r.width - r.height, r.height] : [0, p - 2 * r.width - r.height]
        u /= r.width
        v /= r.height
      } else if (seed[i] < 0.3) {
        // spilling out round it
        u = 0.5 + (Math.random() - 0.5) * 1.4
        v = 0.5 + (Math.random() - 0.5) * 1.6
      } else {
        for (let tries = 0; tries < 6; tries++) {
          u = Math.random()
          v = Math.random()
          if (Math.random() < 0.3 + 0.7 * (looks[k]?.(u, v) ?? 0.5)) break
        }
      }
      return [snap((r.left + u * r.width) / H) * H, snap((r.top + v * r.height) / H) * H]
    }, spawn)
    set({ spring: spawn ? 'tight' : 'flow', current: 0.03, fade: fadeIn ? 0.25 : 0.2, label: 'Visitor' })
    if (spawn) shown = fadeIn ? 0 : 1 // fadeIn: they appear as the cameras fade out
  }

  // Waves across the whole screen, flowing to the right.
  function waves() {
    set({ spring: 'flow', current: 0.25, target: waveAt, label: null, fade: 0.5 })
  }

  function waveAt(i, t) {
    const b = band[i]
    const span = aspect + 0.5
    const x = ((along[i] + t * (0.05 + 0.012 * ((b * 3) % 5))) % 1) * span - 0.25
    const base = 0.08 + (0.84 * (b + 0.5)) / BANDS
    const amp = 0.07 + 0.04 * ((b * 2) % 3)
    const waves = 0.9 + 0.3 * ((b * 5) % 4)
    tx[i] = x
    ty[i] = base + amp * Math.sin(TAU * waves * (x / aspect) + t * (0.7 + 0.08 * b) + b * 1.7) + (seed[i] - 0.5) * 0.075
  }

  // A hand: its 21 points in CSS px (handOnScreen in handMotion.js). Most
  // particles on its bones, some round its joints, a few loose round it.
  function hand(points, { spawn = false, fadeIn = false, label = 'Hand', loose = true } = {}) {
    const palm = Math.hypot(points[9][0] - points[0][0], points[9][1] - points[0][1])
    const centre = [0, 5, 9, 17].reduce((c, k) => [c[0] + points[k][0] / 4, c[1] + points[k][1] / 4], [0, 0])
    fix((i) => {
      const s = seed[i]
      if (s < (loose ? 0.78 : 0.84)) {
        const [a, b] = BONES[i % BONES.length]
        const f = along[i]
        const j = (Math.random() - 0.5) * palm * 0.05
        return [points[a][0] + (points[b][0] - points[a][0]) * f + j, points[a][1] + (points[b][1] - points[a][1]) * f + j]
      }
      if (!loose || s < 0.94) {
        const [x, y] = points[i % points.length]
        const a = along[i] * TAU
        const r = palm * 0.09
        return [x + Math.cos(a) * r, y + Math.sin(a) * r]
      }
      const a = along[i] * TAU
      const r = palm * (0.6 + 1.2 * Math.sqrt(Math.random()))
      return [centre[0] + Math.cos(a) * r, centre[1] + Math.sin(a) * r * 1.2]
    }, spawn)
    // tight either way: they have to land on the fingers, or it's a blob
    set({ spring: 'tight', current: 0.01, fade: fadeIn ? 0.3 : 0.2, label })
    if (spawn) shown = fadeIn ? 0 : 1 // fadeIn: they appear as the drawn hand fades out
  }

  // A polygon in CSS px (the picker's material slab), filled on the grid,
  // more on its edges.
  function polygon(points, label) {
    const poly = points.map(([x, y]) => [x / H, y / H])
    const box = [Math.min(...poly.map((p) => p[0])), Math.min(...poly.map((p) => p[1])), Math.max(...poly.map((p) => p[0])), Math.max(...poly.map((p) => p[1]))]
    fix((i) => {
      if (seed[i] < 0.3) {
        const k = Math.floor(along[i] * poly.length)
        const [a, b] = [poly[k], poly[(k + 1) % poly.length]]
        const f = (along[i] * poly.length) % 1
        return [snap(a[0] + (b[0] - a[0]) * f) * H, snap(a[1] + (b[1] - a[1]) * f) * H]
      }
      for (let tries = 0; tries < 30; tries++) {
        const x = box[0] + Math.random() * (box[2] - box[0])
        const y = box[1] + Math.random() * (box[3] - box[1])
        if (inside(poly, x, y)) return [snap(x) * H, snap(y) * H]
      }
      return [((box[0] + box[2]) / 2) * H, ((box[1] + box[3]) / 2) * H]
    })
    set({ spring: 'flow', current: 0.03, label })
  }

  // Wherever `project()` says, every frame: () => (i, count) → [x, y] CSS px,
  // or null. For the ring under the house, which moves with the 3D camera.
  function follow(project, label) {
    let at = null
    set({
      spring: 'flow',
      current: 0.03,
      label,
      before: () => (at = project()),
      target: (i) => {
        if (!at) return
        const [x, y] = at(i, COUNT)
        tx[i] = x / H
        ty[i] = y / H
      },
    })
  }

  // Like follow, but built up, ring by ring: `project` (ring.js's ringBuilder)
  // puts every particle on one of its rings, 0 the innermost. Over `seconds`
  // one ring after the other leaves where it is (the hand) for its place, so
  // the platform grows out of the hand from the inside to the outside.
  function grow(project, label, seconds) {
    let at = null
    const from = clock()
    set({
      spring: 'flow',
      current: 0.01,
      label,
      before: () => (at = project()),
      target: (i, t) => {
        if (!at) return
        const slot = seconds / (at.rings + 0.5)
        if (t - from < (at.ringOf(i, COUNT) + seed[i] * 0.3) * slot) return // not its ring's turn yet: it stays
        const [x, y] = at(i, COUNT)
        tx[i] = x / H
        ty[i] = y / H
      },
    })
  }

  // Out of where they are, away from (x, y) in CSS px, then on into the waves.
  function burst(x, y) {
    const cx = x / H
    const cy = y / H
    for (let i = 0; i < COUNT; i++) {
      const dx = xs[i] - cx
      const dy = ys[i] - cy
      const d = Math.hypot(dx, dy) || 1
      const speed = 0.9 + Math.random() * 2
      vx[i] += (dx / d) * speed
      vy[i] += (dy / d) * speed
    }
    set({ spring: 'loose', current: 0.3, fade: 0.12, target: waveAt, label: null })
  }

  // Down to the bottom edge, where the ring comes up from.
  function sink() {
    fix((i) => [(xs[i] + (seed[i] - 0.5) * 0.15) * H, (1.02 + seed[i] * 0.06) * H])
    set({ spring: 'flow', current: 0.1, label: null })
  }

  // Everything fades out where it is (the thing they formed takes over).
  function fadeOut(seconds = 0.8) {
    stage = { ...stage, opacity: 0, fade: seconds / 3 }
    wake()
  }

  // --- each frame -------------------------------------------------------------

  function frame(now) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
    last = now
    const t = now / 1000
    shown += (stage.opacity - shown) * (1 - Math.exp(-dt / stage.fade))

    stage.before?.()
    if (stage.target) for (let i = 0; i < COUNT; i++) stage.target(i, t)
    // the spring tightens over the first moment of a stage: the particles
    // sweep into the new shape, they don't snap
    const [k0, d0] = SPRINGS[stage.spring]
    const ramp = Math.min(1, (t - stage.at) / 0.9)
    const k = k0 * (0.25 + 0.75 * ramp * ramp)
    const damp = Math.exp(-d0 * (0.5 + 0.5 * ramp) * dt)
    const push = stage.current
    const span = aspect + 0.5
    for (let i = 0; i < COUNT; i++) {
      // a wave that wrapped round: the particle goes round with it
      if (stage.target === waveAt && xs[i] - tx[i] > span / 2) xs[i] -= span
      const a = noise(xs[i] * 2, ys[i] * 2, t * 0.25) * TAU
      vx[i] = (vx[i] + ((tx[i] - xs[i]) * k + Math.cos(a) * push) * dt) * damp
      vy[i] = (vy[i] + ((ty[i] - ys[i]) * k + Math.sin(a) * push) * dt) * damp
      xs[i] += vx[i] * dt
      ys[i] += vy[i] * dt
    }

    light(dt)
    tracker?.step(t)
    draw(t)

    // Faded out: sleep until the next stage.
    if (stage.opacity === 0 && shown < 0.01) {
      shown = 0
      ctx.clearRect(0, 0, W, H)
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  function light(dt) {
    const { white, blue, cols } = swarm
    const fade = Math.exp(-dt / TRAIL)
    for (let i = 0; i < white.length; i++) {
      white[i] *= fade
      blue[i] *= fade
    }
    const plot = (grid, x, y, level) => {
      const col = Math.floor(x * ROWS)
      const row = Math.floor(y * ROWS)
      if (col < 0 || col >= cols || row < 0 || row >= ROWS) return
      const j = row * cols + col
      if (grid[j] < level) grid[j] = level
    }
    for (let i = 0; i < COUNT; i++) {
      const level = 0.55 + 0.45 * seed[i]
      // one in eight is blue, as in the stills
      plot(seed[i] > 0.88 ? blue : white, xs[i], ys[i], level)
      // fast: a short blue streak behind it
      const sx = vx[i] * dt
      const sy = vy[i] * dt
      const steps = Math.min(4, Math.floor(Math.hypot(sx, sy) * ROWS))
      for (let n = 1; n <= steps; n++) plot(blue, xs[i] - (sx * n) / steps, ys[i] - (sy * n) / steps, level * (1 - n / (steps + 1)) * 0.8)
    }
  }

  const paths = { white: [], blue: [] }
  function draw(t) {
    ctx.clearRect(0, 0, W, H)
    if (shown < 0.005) return
    const { white, blue, cols } = swarm
    for (let l = 0; l <= LEVELS; l++) {
      paths.white[l] = new Path2D()
      paths.blue[l] = new Path2D()
    }
    const cell = H / ROWS
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < cols; col++) {
        const j = row * cols + col
        const w = white[j]
        const b = blue[j]
        if (w < DARK && b < DARK) continue
        const color = w > 0.4 && w >= b * 0.6 ? 'white' : 'blue'
        const lit = Math.min(1, Math.max(w, b))
        const size = cell * 0.84 * (0.45 + 0.55 * lit)
        const gap = (cell - size) / 2
        paths[color][Math.ceil(lit * LEVELS)].rect(col * cell + gap, row * cell + gap, size, size)
      }
    }
    for (const color of ['blue', 'white']) {
      for (let l = 1; l <= LEVELS; l++) {
        ctx.fillStyle = rgba(COLORS[color], (0.22 + 0.78 * (l / LEVELS)) * (color === 'blue' ? 0.85 : 1) * shown)
        ctx.fill(paths[color][l])
      }
    }
    if (tracker) {
      ctx.globalAlpha = shown
      tracker.draw(ctx, H, t)
      ctx.globalAlpha = 1
    }
  }

  function wake() {
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }

  addEventListener('resize', resize)
  resize()
  return {
    pulse,
    cameras,
    waves,
    hand,
    polygon,
    follow,
    grow,
    burst,
    sink,
    fadeOut,
    dispose() {
      removeEventListener('resize', resize)
      cancelAnimationFrame(raf)
    },
  }
}

// How light a canvas is at (u, v), 0…1, or null when it can't be read.
function readable(canvas) {
  try {
    const w = canvas.width
    const h = canvas.height
    if (!w || !h) return null
    const data = canvas.getContext('2d').getImageData(0, 0, w, h).data
    return (u, v) => {
      const j = (Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))) * 4
      return Math.min(1, (data[j] + data[j + 1] + data[j + 2]) / 400)
    }
  } catch {
    return null
  }
}

// Is (x, y) inside the polygon? (even-odd)
function inside(poly, x, y) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}
