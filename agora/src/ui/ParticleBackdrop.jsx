// The background of the waiting scenes: the same pixel particles as the
// particles screens (ui/ParticlesScreen.jsx, particles/render/canvas.js),
// showing the move that was placed last, as the halls' screens do. Nothing
// placed yet: a dark screen. Nothing reacts to the pointer. Kept quiet: dimmed
// (index.css) and slowed down (PACE), so it stays in the background.
//
// One canvas, drawn in a requestAnimationFrame loop outside React; it only
// runs while `active`.

import { useEffect, useRef } from 'react'
import { SURFACES_BY_ID } from '../config/room'
import { fromPocMove } from '../particles/adapters'
import { resolve } from '../particles/engine/resolve'
import { createRenderer } from '../particles/render/canvas'

// How fast the backdrop's particles move, against the particles screens' 1.
const PACE = 0.4

export function ParticleBackdrop({ active = true, move = null }) {
  const canvas = useRef(null)
  const surface = move && SURFACES_BY_ID[move.surfaceId]

  useEffect(() => {
    if (!active) return
    const renderer = createRenderer(canvas.current)
    let clock = 0
    if (surface) {
      try {
        renderer.show(resolve(fromPocMove(move, surface)), clock)
      } catch (err) {
        console.warn(err.message) // a material or room the particles don't know yet
      }
    }

    let raf
    let last = performance.now()
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      clock += Math.min(0.05, (now - last) / 1000) * PACE
      last = now
      renderer.frame(clock)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      renderer.dispose()
    }
    // the move's identity, not the object: a new state with the same move doesn't restart it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, move?.round, move?.surfaceId, move?.materialId])

  return <canvas ref={canvas} className="particle-backdrop" aria-hidden="true" />
}
