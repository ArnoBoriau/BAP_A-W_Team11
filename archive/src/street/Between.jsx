// From one house to the next in the tour, in the pixels of the game's
// particles screens (house/particles, a copy from agora):
//
//   out   the material laser runs back over the house you saw (as when a
//         material is sent): behind its front the house turns into pixels, its
//         last material as a mosaic, then the particles of its last move
//   then  the screen is all particles; behind them the camera goes to the next house
//   in    the laser comes in with the next house's last material (as when one
//         comes in): ahead of it the old particles break up, right behind it
//         the material shows, and further back the pixels drop away one by one,
//         and there's the house
//
// The renderer draws its pixels on the canvas as on a particles screen; here
// the canvas is cut open where the house shows, cell by cell on the same grid,
// with the laser's own timing (house/config/laser.js).
//   run       a new transition (a number: every new one starts it)
//   from, to  the house you saw (none: the street) and the next one
//   onCovered the screen is all particles: change the house behind them
//   onDone    the house is all there again

import { useEffect, useRef } from 'react'
import { END_SPEED, LASER, LEAD, SWEEP, landsAt, sweepEase } from '../house/config/laser'
import { SURFACES_BY_ID } from '../house/config/room'
import { fromPocMove } from '../house/particles/adapters'
import { resolve } from '../house/particles/engine/resolve'
import { createRenderer } from '../house/particles/render/canvas'
import { ROWS } from '../house/particles/render/swarm'

// In pixels of the grid, across the front.
const RAGGED = 12 // how ragged the edge between house and pixels is
const MOSAIC = 22 // going in: this far behind the front, the pixels start to drop away
const HOLD_MS = 900 // all particles, between going out and coming in

// The particles of a house's last move: the same as on the particles screens
// right after it was placed.
function recipeOf(house) {
  const move = house?.moves.at(-1)
  if (!move) return null
  try {
    return { recipe: resolve(fromPocMove(move, SURFACES_BY_ID[move.surfaceId])), materialId: move.materialId }
  } catch (err) {
    console.warn(err.message) // a material or room the particles don't know
    return null
  }
}

// The same number (0…1) for the same pixel, every frame (as in render/canvas.js).
const chance = (col, row) => {
  const n = Math.sin(col * 127.1 + row * 311.7) * 43758.5453
  return n - Math.floor(n)
}

// How far the front is (0…1 across the screen, and on as it leaves), `t`
// seconds after it starts to move.
const frontAt = (t) => (t < 0 ? 0 : sweepEase(t / SWEEP) + Math.max(0, t / SWEEP - 1) * END_SPEED)

export function Between({ run, from, to, onCovered, onDone }) {
  const canvas = useRef(null)
  const laser = useRef(null) // { mode, movesAt }: the laser going now, its front's start (performance.now())
  const sweep = useRef(null) // sweep.current(mode, house): a laser over the whole screen

  // The latest of everything, for the frame loop: the street fetching its
  // houses again (new objects, the same houses) doesn't start it over.
  const props = useRef(null)
  useEffect(() => {
    props.current = { from, to, onCovered, onDone }
  })

  useEffect(() => {
    const el = canvas.current
    const r = createRenderer(el)
    const ctx = el.getContext('2d')
    let clock = 0
    let raf
    let last = performance.now()
    let timer

    // A laser over the whole screen, lighting up now. (render/canvas.js lets
    // a new one take over one that's still only lit.)
    sweep.current = (mode, house) => {
      const movesAt = performance.now() + LEAD * 1000
      const particles = recipeOf(house)
      // swoosh() takes when the material was sent: its laser moves LASER[mode].sweep later
      if (particles) r.swoosh(particles.recipe, mode, movesAt - LASER[mode].sweep * 1000, [particles.materialId])
      laser.current = { mode, movesAt }
    }

    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const l = laser.current
      if (!l) return
      clock += dt
      r.frame(clock)

      // Where the house shows: cut the canvas open there.
      const out = l.mode === 'out'
      const t = (now - l.movesAt) / 1000
      const at = frontAt(t)
      const W = innerWidth
      const H = innerHeight
      const cell = H / ROWS
      const cols = Math.ceil((W / H) * ROWS)
      const span = cols + ROWS // pixels across the front for the whole sweep
      const hole = new Path2D()
      let open = 0
      for (let col = 0; col < cols; col++) {
        for (let row = 0; row < ROWS; row++) {
          const u = (col + 0.5) / cols
          const v = (row + 0.5) / ROWS
          const behind = (at - (out ? 1 - landsAt(u, v) : landsAt(u, v))) * span // pixels behind the front
          const luck = chance(col, row)
          const house = out ? t < 0 || behind < (luck - 0.5) * RAGGED : behind > MOSAIC + luck * RAGGED
          if (!house) continue
          hole.rect(col * cell, row * cell, cell, cell)
          open++
        }
      }
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 1
      ctx.fillStyle = '#000' // opaque: the renderer leaves its last, see-through one
      ctx.fill(hole)
      ctx.restore()

      if (out && open === 0 && t > 0) {
        // all pixels: the next house, behind them
        laser.current = { mode: 'still', movesAt: Infinity }
        props.current.onCovered()
        timer = setTimeout(() => sweep.current('in', props.current.to), HOLD_MS)
      } else if (l.mode === 'in' && open === cols * ROWS) {
        laser.current = null
        ctx.clearRect(0, 0, W, H)
        props.current.onDone()
      }
    }
    raf = requestAnimationFrame(frame)
    // Nothing going on: the house shows through. (The renderer paints its
    // background on a resize: this one comes after it.)
    const idle = () => laser.current || ctx.clearRect(0, 0, innerWidth, innerHeight)
    idle()
    addEventListener('resize', idle)

    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      removeEventListener('resize', idle)
      r.dispose()
    }
  }, [])

  // Every new transition: out from the house you saw (or the street: then in
  // the colours of the next house).
  useEffect(() => {
    if (!run) return
    const { from, to } = props.current
    sweep.current('out', from ?? to)
  }, [run])

  return <canvas ref={canvas} className="street__between" aria-hidden="true" />
}
