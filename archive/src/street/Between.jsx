// From one house to the next in the tour, as on the game's particles screens
// (house/particles, a copy from agora): the house fades into the pixel
// particles of its last move, then the material laser sweeps in with the next
// house's last material, its colours as a mosaic of pixels behind the front,
// and the particles settle into that move before the next house fades in.
//   shown  the transition is on (it fades in and out: index.css)
//   from   the house just walked through (none when the tour starts)
//   to     the house coming

import { useEffect, useRef } from 'react'
import { SURFACES_BY_ID } from '../house/config/room'
import { fromPocMove } from '../house/particles/adapters'
import { resolve } from '../house/particles/engine/resolve'
import { createRenderer } from '../house/particles/render/canvas'

const STILL_AFTER_MS = 1200 // hidden this long, it stops drawing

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

export function Between({ shown, from, to }) {
  const canvas = useRef(null)
  const renderer = useRef(null)
  const clock = useRef(0)
  const running = useRef(false)

  // Drawn only while it's to be seen; the clock stops in between.
  useEffect(() => {
    const r = (renderer.current = createRenderer(canvas.current))
    let raf
    let last = performance.now()
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!running.current) return
      clock.current += dt
      r.frame(clock.current)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      r.dispose()
    }
  }, [])

  // The houses, kept for when it starts: the street fetching them again (new
  // objects, the same houses) doesn't start it over.
  const houses = useRef(null)
  useEffect(() => {
    houses.current = { from, to }
  })

  useEffect(() => {
    if (!shown) {
      const timer = setTimeout(() => (running.current = false), STILL_AFTER_MS)
      return () => clearTimeout(timer)
    }
    running.current = true
    const r = renderer.current
    const before = recipeOf(houses.current.from)
    const next = recipeOf(houses.current.to)
    if (before) r.show(before.recipe, clock.current)
    // as when a material comes in on the particles screen: it sweeps in a moment later
    if (next) r.swoosh(next.recipe, 'in', performance.now(), [next.materialId])
  }, [shown])

  return <canvas ref={canvas} className="street__between" data-shown={shown} aria-hidden="true" />
}
