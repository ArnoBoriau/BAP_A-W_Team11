// Draws the particles on a 2D canvas, as square pixels on a grid: white for the
// particles, light blue for their trails and the lines between them (the designers' new style,
// the same pixels as in ui/MaterialLaser.jsx). The particles themselves are
// in swarm.js, and the recognition boxes over them in tracker.js.
//
// A new choice comes in one of two ways:
//   show()    a morph: the particles that are there gather into the new form
//   swoosh()  a laser sweeps over the whole screen and replaces them: ahead of
//             it the old ones break up, behind it the new ones appear
//
// The engine (src/engine) doesn't know about canvases, so this file can later
// be swapped for a react-three-fiber renderer (board step 7: useFrame).

import { END_SPEED, LASER, LEAD, SWEEP, sweepEase } from '../../config/laser.js'
import { createRandom } from '../engine/random.js'
import { ROWS, createSwarm } from './swarm.js'
import { createTracker } from './tracker.js'

export const COLORS = { bg: '#0e1111', white: [255, 255, 255], blue: [158, 197, 255] }
const LEVELS = 6 // brightness steps: one path each, much faster than one per pixel
const DARK = 0.06 // a pixel less lit than this isn't drawn

// The laser (its timing: config/laser.js).
const BREAK = 16 // pixels ahead of it where the old ones break up
const SPARKLE = 12 // pixels behind it where the new ones still glow
const WAKE = 44 // pixels: how long its longest streaks are
const STREAKS = 70
const DRAG = 1.1 // how hard it drags the new particles along (screen heights / s)

const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`

// The same number (0…1) for the same pixel, every frame.
const chance = (col, row) => {
  const n = Math.sin(col * 127.1 + row * 311.7) * 43758.5453
  return n - Math.floor(n)
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  let W = 0
  let H = 0
  let swarm = null
  let last = null // the previous frame's time
  let laser = null // see swoosh(); x in pixels of the grid

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    W = innerWidth
    H = innerHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    clear()
    if (laser?.moving) laser = null
    swarm?.resize(W / H)
  }

  function clear() {
    ctx.fillStyle = COLORS.bg
    ctx.fillRect(0, 0, W, H)
  }

  const tracked = (next, now) => Object.assign(next, { tracker: createTracker(next, now) })

  function show(recipe, now) {
    // the laser is about to bring something new: let it bring this
    if (laser && !laser.moving) laser.recipe = recipe
    else swarm = tracked(createSwarm(recipe, W / H, now, swarm), now)
  }

  // mode: 'in' | 'out'. startedAt: when the material was sent
  // (performance.now()). The laser comes a moment later, together with the one
  // on the player's screen, and follows the real time like that one.
  function swoosh(recipe, mode, startedAt) {
    const random = createRandom(recipe.seed)
    const streaks = Array.from({ length: STREAKS }, () => ({
      row: Math.floor(random() * ROWS),
      lag: Math.floor(random() ** 2 * 10),
      length: 6 + Math.floor(random() ** 2 * WAKE),
      color: random() < 0.35 ? 'white' : 'blue',
    }))
    const { sweep, dir } = LASER[mode]
    laser = { recipe, startsAt: startedAt + sweep * 1000, dir, streaks, old: null, moving: false, power: 0, x: null }
  }

  function frame(now) {
    const dt = last === null ? 1 / 60 : Math.min(0.05, Math.max(0, now - last))
    last = now
    if (laser) sweep(now)
    if (!swarm) return
    for (const s of [swarm, laser?.old]) {
      s?.step(now, dt)
      s?.tracker.step(now)
    }

    clear()
    if (!laser?.power) return drawSwarm(swarm, now)
    const { dir, x, old, moving, power } = laser
    if (!moving) drawSwarm(swarm, now, (col) => (col - x) * dir, BREAK * power, true)
    else {
      if (old) drawSwarm(old, now, (col) => (col - x) * dir, BREAK, true)
      drawSwarm(swarm, now, (col) => (x - col) * dir, SPARKLE, false)
    }
    drawLaser()
  }

  // Where the laser is now. It lights up at the edge (LEAD), crosses the screen
  // (SWEEP), then its wake runs on until it's gone.
  function sweep(now) {
    const t = (performance.now() - laser.startsAt) / 1000
    laser.power = Math.min(1, Math.max(0, (t + LEAD) / LEAD))
    if (!laser.power) return
    if (t >= 0 && !laser.moving) {
      laser.moving = true
      laser.old = swarm
      swarm = tracked(createSwarm(laser.recipe, W / H, now, 'home'), now)
    }
    const cols = (W / H) * ROWS
    const along = sweepEase(t / SWEEP) + Math.max(0, t / SWEEP - 1) * END_SPEED
    if ((along - 1) * cols > WAKE + 10) {
      laser = null
      return
    }
    const x = laser.dir > 0 ? along * cols : (1 - along) * cols
    if (laser.moving && laser.x !== null) swarm.kick(laser.x / ROWS, x / ROWS, DRAG * laser.dir)
    laser.x = x
  }

  function drawSwarm(which, now, from, zone, breaking) {
    drawPixels(which, from, zone, breaking)
    which.tracker.draw(ctx, H, now, from)
  }

  // A swarm's lit pixels. With `from` (a column's distance to the laser): only
  // those on its own side, and in the first `zone` pixels it breaks up (the
  // old ones) or still glows (the new ones).
  const paths = { white: [], blue: [] }
  function drawPixels({ white, blue, cols, recipe }, from, zone, breaking) {
    for (let l = 0; l <= LEVELS; l++) {
      paths.white[l] = new Path2D()
      paths.blue[l] = new Path2D()
    }
    const s = recipe.settings
    const cell = H / ROWS
    const full = 0.84 - s.round * 0.14 // soft materials: smaller pixels, more air

    for (let col = 0; col < cols; col++) {
      const distance = from ? from(col) : Infinity
      if (distance < 0) continue
      const near = distance < zone ? 1 - distance / zone : 0
      for (let row = 0; row < ROWS; row++) {
        const i = row * cols + col
        let w = white[i]
        let b = blue[i]
        if (w < DARK && b < DARK) continue
        let size = full
        if (near) {
          if (breaking) {
            const luck = chance(col, row)
            if (luck < near) continue
            size *= 1 - near * 0.5
            if (luck > 0.6) [w, b] = [0, 1] // the last ones flash blue
          } else w = Math.min(1, Math.max(w, b) + near)
        }
        // white where a particle is now, blue for its trail and the lines
        const color = w > 0.4 && w >= b * 0.6 ? 'white' : 'blue'
        const lit = Math.min(1, Math.max(w, b))
        size *= cell * (0.45 + 0.55 * lit)
        const gap = (cell - size) / 2
        paths[color][Math.ceil(lit * LEVELS)].rect(col * cell + gap, row * cell + gap, size, size)
      }
    }

    // transparent: outlines only, you see through the pixels
    const hollow = s.outline > 0.5
    const floor = hollow ? 0.5 : 0.22 // an outline is little light: brighter
    ctx.lineWidth = (H / 1080) * 1.5
    for (const color of ['blue', 'white']) {
      for (let l = 1; l <= LEVELS; l++) {
        const style = rgba(COLORS[color], (floor + (1 - floor) * (l / LEVELS)) * (color === 'blue' ? 0.85 : 1))
        if (hollow) {
          ctx.strokeStyle = style
          ctx.stroke(paths[color][l])
        } else {
          ctx.fillStyle = style
          ctx.fill(paths[color][l])
        }
      }
    }
  }

  function drawLaser() {
    const { dir, streaks, power } = laser
    const cell = H / ROWS
    const x = laser.x * cell
    ctx.save()
    ctx.globalAlpha = power

    // light: wide behind it, short ahead of it
    const back = x - dir * H * 0.5
    const front = x + dir * H * 0.09
    const wake = ctx.createLinearGradient(back, 0, x, 0)
    wake.addColorStop(0, rgba(COLORS.blue, 0))
    wake.addColorStop(0.7, rgba(COLORS.blue, 0.07))
    wake.addColorStop(1, rgba(COLORS.blue, 0.42))
    ctx.fillStyle = wake
    ctx.fillRect(Math.min(back, x), 0, Math.abs(x - back), H)
    const glow = ctx.createLinearGradient(x, 0, front, 0)
    glow.addColorStop(0, rgba(COLORS.blue, 0.42))
    glow.addColorStop(1, rgba(COLORS.blue, 0))
    ctx.fillStyle = glow
    ctx.fillRect(Math.min(front, x), 0, Math.abs(front - x), H)

    // streaks of pixels it pulls along
    const head = Math.floor(laser.x)
    for (const { row, lag, length, color } of laser.moving ? streaks : []) {
      for (let n = 0; n < length; n++) {
        const rest = 1 - n / length
        const size = cell * 0.84 * (0.3 + 0.7 * rest)
        const gap = (cell - size) / 2
        ctx.fillStyle = rgba(COLORS[color], rest ** 2)
        ctx.fillRect((head - dir * (lag + n)) * cell + gap, row * cell + gap, size, size)
      }
    }

    // the beam
    const beam = (H / 1080) * 4
    ctx.shadowColor = rgba(COLORS.blue, 1)
    ctx.shadowBlur = (H / 1080) * 60
    ctx.fillStyle = '#ffffff'
    for (let n = 0; n < 3; n++) ctx.fillRect(x - beam / 2, -H * 0.05, beam, H * 1.1)
    ctx.restore()
  }

  addEventListener('resize', resize)
  resize()
  const dispose = () => removeEventListener('resize', resize)
  return { show, swoosh, frame, dispose }
}
