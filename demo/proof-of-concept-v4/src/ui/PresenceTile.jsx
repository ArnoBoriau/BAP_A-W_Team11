// FaceTime-style tile, top right: the other player, abstracted. 16:9, like
// the camera feed. No text: the figures say it all (an empty hall is an
// empty, idling screen).
//
//   big canvas   → the other player as a soft figure (from their 17 points)
//   small inset  → yourself, drawn the same way: exactly what they see of you
//
// Everything moves in a requestAnimationFrame loop outside React; React
// renders the tile once.
//
// The same poses also feed the presence detector (the pulse mechanism): is
// this player really standing here? That goes to GameState, which pauses the
// game until both players are.

import { useEffect, useRef } from 'react'
import { useGame } from '../state/GameState'
import { COLORS, hallName, other } from '../state/game'
import { startTracking } from '../presence/tracking'
import { createPoseLink } from '../presence/poseLink'
import { createFigure } from '../presence/figure'
import { createPresence } from '../presence/presence'

const BACKGROUND = '#1d1d1b'
const STALE_MS = 1000 // no pose for this long = nobody there

export function PresenceTile() {
  const { player, opponent, computer, setSeen, meter } = useGame()
  const remoteCanvas = useRef(null)
  const selfCanvas = useRef(null)
  const computerRef = useRef(computer)

  useEffect(() => {
    computerRef.current = computer
  }, [computer])

  useEffect(() => {
    const link = createPoseLink(player)
    const mine = { points: null, aspect: 4 / 3 }
    const them = createFigure()
    const me = createFigure()
    const presence = createPresence()

    const stop = startTracking({
      onStatus: (status) => {
        // No camera, no way to tell: don't lock this player out of the game.
        if (status === 'blocked') setSeen(true)
      },
      onPose: (points, aspect) => {
        mine.points = points
        mine.aspect = aspect
        link.send(points, aspect, false)
        presence.update(points)
        meter.progress = presence.progress()
        setSeen(presence.state.present) // React skips it when nothing changed
      },
    })

    let raf
    let last = performance.now()
    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const r = link.remote
      // Playing the computer: whoever is at the other screen isn't in this game.
      const fresh = now - r.at < STALE_MS && !computerRef.current
      const points = fresh && !r.hidden ? r.points : null

      them.update(points, r.aspect, dt)
      me.update(mine.points, mine.aspect, dt)

      const t = now / 1000
      if (remoteCanvas.current) {
        them.draw(remoteCanvas.current, {
          color: COLORS[other(player)],
          background: BACKGROUND,
          idle: 1 - them.presence(),
          time: t,
        })
      }
      if (selfCanvas.current) {
        me.draw(selfCanvas.current, { color: COLORS[player], background: BACKGROUND })
      }

      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      stop()
      link.close()
      setSeen(false)
    }
  }, [player, setSeen, meter])

  return (
    <section className="tile" aria-label={`${hallName(opponent)}, abstracted`}>
      <canvas ref={remoteCanvas} className="tile__remote" />
      <canvas ref={selfCanvas} className="tile__self" title="What the other hall sees of you" />
    </section>
  )
}
