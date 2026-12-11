// One field of particles, alive: where every particle is, how it moves, and
// which pixels of the screen it lights. render/canvas.js draws those pixels.
//
// How the particles move (v3, after tests/dots-lines): every particle has a
// velocity. Two forces act on it:
//   - a spring to its home: where the engine puts it at this moment
//     (engine/motion.js: the pattern plus the material's own movement)
//   - a flow field: a slow, swirling current, shaped by the material
//     (flowing materials drift fast, still ones slowly, linear ones run along a grain)
// Right after a choice the spring is tight: the particles gather into the new
// form (that's the morph, with a little overshoot). Then it loosens: while
// nobody chooses anything, the particles roam around the form on the current,
// and particles that come close join with lines that come and go.
//
// The screen is a grid of pixels, ROWS high. A pixel lights up when a particle
// or a line passes and fades after it: slowly for flowing materials (a trail),
// at once for rigid ones.

import { buildField } from '../engine/build.js'
import { place } from '../engine/motion.js'
import { createNoise, createRandom } from '../engine/random.js'

export const ROWS = 108 // pixels over the height of the screen: 10 px each at 1080p

const MAX = 2400
const TAU = Math.PI * 2

// The tension over time, after a choice (seconds).
const GATHER = 1.4 // tight until here: the particles gather into the form
const LOOSEN = 9 // loose from here on: they roam around it
const SPRING = [26, 2.2] // pull to the home, tight → loose (1/s²)
const DAMPING = [7, 1.5] // tight → loose (1/s)
const FLOW = 0.26 // the current's push when loose (screen heights /s²)
const REACH = 0.032 // the come-and-go lines: how close particles must be (screen heights)
const FADE = [0.06, 0.4] // how long a pixel glows on, still → flowing (seconds)

const lerp = (a, b, t) => a + (b - a) * t
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

const flowNoise = createNoise(7) // the current runs on across moves

// aspect: the screen's width / height. now: the clock, in seconds.
// from: where its particles start
//   a swarm   where that one's are now: it morphs into this one
//   'home'    in place already (a laser uncovers them)
//   null      scattered over the screen
export function createSwarm(recipe, aspect, now, from = null) {
  const s = recipe.settings
  const xs = new Float32Array(MAX) // screen units: height = 1
  const ys = new Float32Array(MAX)
  const vx = new Float32Array(MAX)
  const vy = new Float32Array(MAX)
  const tx = new Float32Array(MAX) // where the engine wants it
  const ty = new Float32Array(MAX)
  const alphas = new Float32Array(MAX)
  const swarm = { recipe, xs, ys, vx, vy, count: 0, cols: 0, white: null, blue: null, resize, step, kick }

  let field
  let links = [] // the lines that come and go, found again every frame
  resize(aspect)

  if (from === 'home') {
    place(field, 0, xs, ys, alphas)
  } else if (from?.count) {
    for (let i = 0; i < field.count; i++) {
      const j = i % from.count
      xs[i] = from.xs[j]
      ys[i] = from.ys[j]
      vx[i] = from.vx[j]
      vy[i] = from.vy[j]
    }
  } else {
    const random = createRandom(recipe.seed)
    for (let i = 0; i < field.count; i++) {
      xs[i] = random() * field.w
      ys[i] = random()
    }
  }
  // a morph goes on with the pixels that are lit
  if (from?.white?.length === swarm.white.length) {
    swarm.white.set(from.white)
    swarm.blue.set(from.blue)
  }

  // The pattern depends on the screen's shape.
  function resize(nextAspect) {
    field = buildField(recipe, nextAspect)
    swarm.count = field.count
    swarm.cols = Math.ceil(nextAspect * ROWS)
    swarm.white = new Float32Array(swarm.cols * ROWS) // how lit each pixel is, 0…1
    swarm.blue = new Float32Array(swarm.cols * ROWS)
  }

  function step(clock, dt) {
    const t = clock - now
    const loose = smooth(GATHER, LOOSEN, t)
    place(field, t, tx, ty, alphas)
    move(clock, loose, dt)
    light(smooth(0.2, GATHER + 0.6, t), loose, dt)
  }

  function move(clock, loose, dt) {
    const k = lerp(SPRING[0], SPRING[1], loose)
    const damp = Math.exp(-lerp(DAMPING[0], DAMPING[1], loose) * dt)
    // flowing materials drift fast, still ones slowly, but nothing stands still
    const push = FLOW * (0.15 + 0.85 * loose) * (0.5 + s.speed + s.drift * 0.4)
    const scale = lerp(2.4, 1.2, s.curve) // organic: broad swirls; rigid: tighter ones
    // the current itself keeps changing, so the particles never settle where it balances the spring
    const time = clock * (0.16 + 0.2 * s.speed)
    const grain = s.structure === 'linear' ? 0.15 : 1 // linear: the current runs along the grain

    for (let i = 0; i < field.count; i++) {
      const x = xs[i]
      const y = ys[i]
      const a = flowNoise(x * scale, y * scale, time) * TAU * grain
      vx[i] = (vx[i] + ((tx[i] - x) * k + Math.cos(a) * push) * dt) * damp
      vy[i] = (vy[i] + ((ty[i] - y) * k + Math.sin(a) * push) * dt) * damp
      xs[i] = x + vx[i] * dt
      ys[i] = y + vy[i] * dt
    }
  }

  // The laser's front just passed the particles where passed(x, y) (x, y as
  // xs, ys: screen heights): it drags them along, by (dx, dy) screen heights / s.
  function kick(passed, dx, dy) {
    for (let i = 0; i < field.count; i++) {
      if (!passed(xs[i], ys[i])) continue
      const pull = 0.3 + field.phase[i] * 0.7
      vx[i] += dx * pull
      vy[i] += dy * pull
    }
  }

  // --- pixels ----------------------------------------------------------------

  function light(lineIn, loose, dt) {
    const { white, blue } = swarm
    const fade = Math.exp(-dt / lerp(FADE[0], FADE[1], Math.max(s.drift, loose * 0.55)))
    for (let i = 0; i < white.length; i++) {
      white[i] *= fade
      blue[i] *= fade
    }

    const strength = 0.4 + s.opacity * 0.6
    for (let m = 0; m < field.lines.length; m += 2) {
      const i = field.lines[m]
      const j = field.lines[m + 1]
      // stretched too far (mid-morph, or roamed apart): no line
      if (Math.hypot(xs[j] - xs[i], ys[j] - ys[i]) > 0.1) continue
      line(i, j, Math.min(alphas[i], alphas[j]) * 0.55 * lineIn * strength)
    }
    if (loose > 0.05) {
      findLinks()
      for (const [i, j, near] of links) line(i, j, near * 0.6 * loose * strength)
    }

    for (let i = 0; i < field.count; i++) {
      const level = alphas[i] * (0.55 + 0.45 * field.size[i]) * (0.35 + 0.65 * s.opacity)
      // one in ten is blue, like the loose pixels of a material (ui/MaterialLaser.jsx)
      plot(field.phase[i] < 0.1 ? blue : white, xs[i], ys[i], level)
      // translucent: a blue haze around it
      if (s.glow > 0.05 && alphas[i] > 0.2) {
        const haze = s.glow * 0.3 * alphas[i]
        plot(blue, xs[i] - 1 / ROWS, ys[i], haze)
        plot(blue, xs[i] + 1 / ROWS, ys[i], haze)
        plot(blue, xs[i], ys[i] - 1 / ROWS, haze)
        plot(blue, xs[i], ys[i] + 1 / ROWS, haze)
      }
    }
  }

  function plot(grid, x, y, level) {
    const col = Math.floor(x * ROWS)
    const row = Math.floor(y * ROWS)
    if (col < 0 || col >= swarm.cols || row < 0 || row >= ROWS) return
    const i = row * swarm.cols + col
    if (grid[i] < level) grid[i] = level
  }

  function line(i, j, level) {
    const dx = xs[j] - xs[i]
    const dy = ys[j] - ys[i]
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * ROWS)
    for (let n = 1; n < steps; n++) plot(swarm.blue, xs[i] + (dx * n) / steps, ys[i] + (dy * n) / steps, level)
  }

  // While loose: particles that roam close to each other join with a line,
  // like tests/dots-lines. Each links to its nearest.
  function findLinks() {
    const cells = new Map()
    const key = (x, y) => x * 4096 + y
    links = []
    for (let i = 0; i < field.count; i++) {
      if (alphas[i] < 0.2) continue
      const k = key(Math.floor(xs[i] / REACH), Math.floor(ys[i] / REACH))
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(i)
    }
    for (let i = 0; i < field.count; i++) {
      if (alphas[i] < 0.2) continue
      let best = -1
      let nearest = REACH
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (const j of cells.get(key(Math.floor(xs[i] / REACH) + ox, Math.floor(ys[i] / REACH) + oy)) ?? []) {
            if (j <= i) continue // each pair once
            const d = Math.hypot(xs[j] - xs[i], ys[j] - ys[i])
            if (d < nearest) {
              nearest = d
              best = j
            }
          }
        }
      }
      if (best >= 0) links.push([i, best, 1 - nearest / REACH])
    }
  }

  return swarm
}
