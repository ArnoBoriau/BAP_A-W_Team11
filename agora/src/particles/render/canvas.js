// Draws the particles on a 2D canvas, as square pixels on a grid: white for the
// particles, light blue for their trails and the lines between them (the designers' new style,
// the same pixels as in ui/MaterialLaser.jsx). The particles themselves are
// in swarm.js, and the recognition boxes over them in tracker.js.
//
// A new choice comes in one of two ways:
//   show()    a morph: the particles that are there gather into the new form
//   swoosh()  the material laser: the same moment as on the player's screen
//             (ui/MaterialLaser.jsx), over the whole screen. A front runs
//             diagonally from the top-right corner (back to it going out);
//             ahead of it the old particles break up, right behind it the
//             material itself shows, in its own colours, as a mosaic of
//             pixels, and further back that settles into the new particles.
//             A dashed scanner window rides the front, tagged like the boxes.
//
// The engine (src/engine) doesn't know about canvases, so this file can later
// be swapped for a react-three-fiber renderer (board step 7: useFrame).

import { END_SPEED, LASER, LEAD, SWEEP, landsAt, scanTag, sweepEase } from '../../config/laser.js'
import { MATERIALS_BY_ID } from '../../config/materials.js'
import { materialPixels } from '../../textures/pixels.js'
import { ROWS, createSwarm } from './swarm.js'
import { COLOR as BOX_COLOR, KINDS, createTracker, drawBox } from './tracker.js'
import { PIXEL_RATIO } from '../../pixelRatio'

export const COLORS = { bg: '#0e1111', white: [255, 255, 255], blue: [158, 197, 255] }
const LEVELS = 6 // brightness steps: one path each, much faster than one per pixel
const DARK = 0.06 // a pixel less lit than this isn't drawn

// The laser (its timing: config/laser.js). Distances in pixels of the grid,
// across the front.
const BREAK = 16 // ahead of it, where the old particles break up
const MOSAIC = 22 // behind it, where the material itself shows, fading into the particles
const TILE = 31 // the material's texture, this many pixels square, tiled over the screen
const DRAG = 0.8 // how hard it drags the new particles along (screen heights / s)
const WINDOW = 0.42 // the scanner window's side, in screen heights
const GONE = 1.35 // of the sweep: the front and its window have left the screen

const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))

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
    const dpr = PIXEL_RATIO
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
  // materialIds: what it carries (the game's ids), for its colours and its tag.
  function swoosh(recipe, mode, startedAt, materialIds = []) {
    const material = MATERIALS_BY_ID[materialIds[0]]
    laser = {
      recipe,
      startsAt: startedAt + LASER[mode].sweep * 1000,
      out: mode === 'out',
      colour: material ? materialPixels(material, TILE) : null,
      label: material?.label ?? recipe.material.label,
      old: null,
      moving: false,
      power: 0,
      at: null, // how far the front is, 0…1 (and on, while it leaves)
    }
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
    const { old, moving, power } = laser
    const ahead = aheadOfFront()
    if (!moving) drawSwarm(swarm, now, ahead, BREAK * power, true)
    else {
      if (old) drawSwarm(old, now, ahead, BREAK, true)
      drawSwarm(swarm, now, (col, row) => -ahead(col, row), MOSAIC, false)
    }
    drawScan(now)
  }

  // When the front reaches a point (0…1 across and down), of the sweep.
  const lands = (u, v) => (laser.out ? 1 - landsAt(u, v) : landsAt(u, v))
  // How many pixels a pixel is ahead of the front (behind it: negative).
  function aheadOfFront() {
    const cols = (W / H) * ROWS
    const span = cols + ROWS // pixels across the front for the whole sweep, about
    const at = laser.at ?? 0
    return (col, row) => (lands((col + 0.5) / cols, (row + 0.5) / ROWS) - at) * span
  }

  // Where the laser is now. It lights up (LEAD), its front crosses the screen
  // (SWEEP), then runs on until it and its window are gone.
  function sweep(now) {
    const t = (performance.now() - laser.startsAt) / 1000
    laser.power = Math.min(1, Math.max(0, (t + LEAD) / LEAD))
    if (!laser.power) return
    if (t >= 0 && !laser.moving) {
      laser.moving = true
      laser.old = swarm
      swarm = tracked(createSwarm(laser.recipe, W / H, now, 'home'), now)
    }
    const at = Math.max(0, sweepEase(t / SWEEP) + Math.max(0, t / SWEEP - 1) * END_SPEED)
    if (at > GONE) {
      laser = null
      return
    }
    // the particles it just passed are dragged along, the way it goes
    const from = laser.at
    if (laser.moving && from !== null && at > from) {
      const aspect = W / H
      const pull = (DRAG / Math.SQRT2) * (laser.out ? 1 : -1)
      swarm.kick((x, y) => {
        const l = lands(x / aspect, y)
        return l >= from && l < at
      }, pull, -pull)
    }
    laser.at = at
  }

  function drawSwarm(which, now, from, zone, breaking) {
    drawPixels(which, from, zone, breaking)
    which.tracker.draw(ctx, H, now, from)
  }

  // A swarm's lit pixels. With `from` (a pixel's distance to the laser's
  // front, aheadOfFront()): only those on its own side, and in the first
  // `zone` pixels it breaks up (the old ones) or shows the material (the new ones).
  const paths = { white: [], blue: [] }
  function drawPixels({ white, blue, cols, recipe }, from, zone, breaking) {
    for (let l = 0; l <= LEVELS; l++) {
      paths.white[l] = new Path2D()
      paths.blue[l] = new Path2D()
    }
    const s = recipe.settings
    const cell = H / ROWS
    const full = 0.84 - s.round * 0.14 // soft materials: smaller pixels, more air

    const colour = !breaking && laser?.colour
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < ROWS; row++) {
        const distance = from ? from(col, row) : Infinity
        if (distance < 0) continue
        const near = distance < zone ? 1 - distance / zone : 0
        const i = row * cols + col
        let w = white[i]
        let b = blue[i]
        // right behind the front: the material itself, every pixel of it at
        // first, fewer and fewer further back, where the particles take over
        if (near && colour && chance(col, row) < near ** 1.5) {
          const fresh = near > 0.92 ? (near - 0.92) / 0.08 : 0 // the front edge: still white
          const size = cell * (near > 0.5 ? 1 : 0.84)
          ctx.fillStyle = rgba(mix(colour(col, row), COLORS.white, fresh * 0.6), Math.min(1, 0.35 + near))
          ctx.fillRect(col * cell + (cell - size) / 2, row * cell + (cell - size) / 2, size, size)
          continue
        }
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

  // The front's light and the scanner window riding it.
  function drawScan(now) {
    const { power, out } = laser
    const at = laser.at ?? 0
    const leaving = Math.min(1, Math.max(0, (GONE - at) / (GONE - 1)))
    ctx.save()
    ctx.globalAlpha = power * leaving

    // The front's middle: on the diagonal from the top-right corner to the
    // bottom-left one (back the other way going out). `ahead`: the way it goes.
    const along = out ? 1 - at : at
    const fx = W * (1 - along)
    const fy = H * along
    const n = Math.hypot(1 / W, 1 / H)
    const ahead = [(-1 / W / n) * (out ? -1 : 1), (1 / H / n) * (out ? -1 : 1)]

    // light: wide behind it, short ahead of it
    const at_ = (d) => [fx + ahead[0] * d, fy + ahead[1] * d]
    const light = ctx.createLinearGradient(...at_(-H * 0.45), ...at_(H * 0.04))
    light.addColorStop(0, rgba(COLORS.blue, 0))
    light.addColorStop(0.8, rgba(COLORS.blue, 0.05))
    light.addColorStop(0.92, rgba(COLORS.blue, 0.13))
    light.addColorStop(1, rgba(COLORS.blue, 0))
    ctx.fillStyle = light
    ctx.fillRect(0, 0, W, H)

    // the window: a dashed square on the front, a little behind it, over the
    // material showing there, its dashes running the way it goes
    const u = H / 1080
    const side = H * WINDOW
    const [cx, cy] = at_(-side * 0.2)
    const x = cx - side / 2
    const y = cy - side / 2
    ctx.setLineDash([5 * u, 3.4 * u])
    ctx.lineDashOffset = -now * 16 * u * (out ? -1 : 1)
    ctx.lineWidth = 1.25 * u
    ctx.strokeStyle = `rgba(${BOX_COLOR}, 0.85)`
    ctx.strokeRect(x, y, side, side)
    ctx.setLineDash([])
    // its tag, as on the player's screen (counting up both ways: loading, sending)
    drawBox(ctx, x, y, side, side, { ...KINDS.large, alpha: 0 }, u, scanTag(laser.label, Math.min(1, at)))
    ctx.restore()
  }

  addEventListener('resize', resize)
  resize()
  const dispose = () => removeEventListener('resize', resize)
  return { show, swoosh, frame, dispose }
}
