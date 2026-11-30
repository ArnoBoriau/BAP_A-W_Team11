// FaceTime-style tile, top right: the other player, abstracted. 16:9, like
// the camera feed. No text: the figures say it all (an empty hall is an
// empty, idling screen).
//
//   big canvas   → the other player as a soft, glowing figure: their real
//                  silhouette, shrunk to 48 × 36 before it leaves their
//                  window, blurred, blue, grainy (presence/silhouette.js,
//                  presence/ghost.js; the designers' "Abstract camera").
//                  Without a silhouette (model not loaded yet): the figure
//                  from their 17 points, as before;
//                  the computer, when it plays the other hall: a breathing
//                  field of blue dots (presence/computerFace.js). The two
//                  cross-fade when the computer takes over or steps aside.
//   small inset  → yourself, drawn the same way: exactly what they see of you
// Both figures get real hands with fingers from the hand tracker
// (src/hands/handTracker.js), sent along with the pose.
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
import { drawComputer } from '../presence/computerFace'
import { createGhost } from '../presence/ghost'
import { handInput } from '../hands/handTracker'

const BACKGROUND = '#1d1d1b'
const STALE_MS = 1000 // no pose for this long = nobody there

// This player's hand from the hand tracker, flat [x, y] × 21, or null.
const myHand = () => (handInput.present && handInput.hand ? handInput.hand.flatMap((p) => [p.x, p.y]) : null)
const CROSSFADE = 2 // person ↔ computer (1/s)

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
    const mine = { points: null, aspect: 4 / 3, image: null, imageAt: 0 }
    const them = createFigure()
    const me = createFigure()
    const themGhost = createGhost()
    const meGhost = createGhost()
    const presence = createPresence()

    const stop = startTracking({
      onStatus: (status) => {
        // No camera, no way to tell: don't lock this player out of the game.
        if (status === 'blocked') setSeen(true)
      },
      onPose: (points, aspect) => {
        mine.points = points
        mine.aspect = aspect
        link.send(points, aspect, false, myHand())
        presence.update(points)
        meter.progress = presence.progress()
        setSeen(presence.state.present) // React skips it when nothing changed
      },
      onImage: (image, aspect) => {
        mine.image = image
        mine.imageAt = performance.now()
        mine.aspect = aspect
        link.sendImage(image)
      },
    })

    let raf
    let last = performance.now()
    let cpu = computerRef.current ? 1 : 0 // how much of the computer shows (0…1)
    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const r = link.remote
      // Playing the computer: whoever is at the other screen isn't in this game.
      const fresh = now - r.at < STALE_MS && !computerRef.current
      const points = fresh && !r.hidden ? r.points : null

      them.update(points, r.aspect, dt, points ? r.hand : null)
      me.update(mine.points, mine.aspect, dt, mine.points ? myHand() : null)
      const theirImage = !computerRef.current && now - r.imageAt < STALE_MS ? r.image : null
      themGhost.update(theirImage, dt)
      meGhost.update(now - mine.imageAt < STALE_MS ? mine.image : null, dt)

      const t = now / 1000
      if (remoteCanvas.current) {
        them.draw(remoteCanvas.current, {
          color: COLORS[other(player)],
          background: BACKGROUND,
          idle: 1 - Math.max(them.presence(), themGhost.presence()),
          time: t,
          body: themGhost.presence() < 0.05,
          under: () => themGhost.draw(remoteCanvas.current, { aspect: r.aspect, quiet: them.handRegions() }),
        })
        cpu += ((computerRef.current ? 1 : 0) - cpu) * (1 - Math.exp(-dt * CROSSFADE))
        drawComputer(remoteCanvas.current, { time: t, amount: cpu })
      }
      if (selfCanvas.current) {
        me.draw(selfCanvas.current, {
          color: COLORS[player],
          background: BACKGROUND,
          body: meGhost.presence() < 0.05,
          under: () => meGhost.draw(selfCanvas.current, { aspect: mine.aspect, quiet: me.handRegions() }),
        })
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
