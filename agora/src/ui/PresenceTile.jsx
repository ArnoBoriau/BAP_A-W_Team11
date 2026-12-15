// Two camera tiles, top right, on every player screen (Figma, BAP - Design,
// "Process" 813:128 and 813:139): "You" on the left, the other hall on the
// right and wider. Cut corners (top left, bottom right), a thin blue-grey
// border, the label on a dark chip; a green dot by "Other hall" while
// someone's there. Around both a camera viewfinder: four corner brackets and
// tiny captions above ("CAM 01 · YOU", "CAM 02 · HALL B", "● LIVE"). The
// design's photos are only a stand-in: the tiles draw the live figures.
//
//   other hall   → the other player as a soft, glowing figure: their real
//                  silhouette, shrunk to 48 × 36 before it leaves their
//                  window, blurred, blue, grainy (presence/silhouette.js,
//                  presence/ghost.js; the designers' "Abstract camera").
//                  Without a silhouette (model not loaded yet): the figure
//                  from their 17 points, as before;
//                  the computer, when it plays the other hall: a breathing
//                  field of blue dots (presence/computerFace.js). The two
//                  cross-fade when the computer takes over or steps aside.
//   you          → yourself, drawn the same way: exactly what they see of you
// Both figures get real hands with fingers from the hand tracker
// (src/hands/handTracker.js), sent along with the pose.
//
// The start's particles (ui/introParticles.js) make the cameras, and take
// them apart again: the tiles hide while the pulse's particles form them in the
// middle (WaitingScreen.jsx) and fade in there; after the meeting they hide
// while their particles stream off (HandIntro.jsx) and come back in their corner.
//
// The meeting (the brief, when someone joins; Figma 731:16253 and 731:16281):
// the two tiles glide from the corner to the middle of the screen and grow,
// side by side and the same size, with cut corners, until the game starts.
// The canvases draw at whatever size they are, so it's the same live figures.
// The waiting screen puts the title and the progress bar under them.
//
// Everything moves in a requestAnimationFrame loop outside React; React
// renders the tile once (and again when the meeting starts or ends).
//
// The same poses also feed the presence detector (the pulse mechanism): is
// this player really standing here? That goes to GameState, which pauses the
// game until both players are.

import { useEffect, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { COLORS, hallName, other } from '../state/game'
import { startTracking } from '../presence/tracking'
import { createPoseLink } from '../presence/poseLink'
import { createFigure } from '../presence/figure'
import { createPresence } from '../presence/presence'
import { drawComputer } from '../presence/computerFace'
import { createGhost } from '../presence/ghost'
import { handInput } from '../hands/handTracker'
import { loading } from '../state/loading'

const BACKGROUND = '#0e1111' // the app's background (--bg in index.css)
const STALE_MS = 1000 // no pose for this long = nobody there

// This player's hand from the hand tracker, flat [x, y] × 21, or null.
const myHand = () => (handInput.present && handInput.hand ? handInput.hand.flatMap((p) => [p.x, p.y]) : null)
const CROSSFADE = 2 // person ↔ computer (1/s)

export function PresenceTile() {
  const { player, computer, otherHere, setSeen, meter, meeting, transition, together } = useGame(useShallow((s) => ({ player: s.player, computer: s.computer, otherHere: s.otherHere, setSeen: s.setSeen, meter: s.meter, meeting: s.meeting, transition: s.transition, together: s.together })))
  const them = computer ? 'Computer' : hallName(other(player))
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
        loading.body = status // for the loading bar (LoadingScreen.jsx)
        // No camera, no way to tell: don't lock this player out of the game.
        if (status === 'blocked') setSeen(true)
      },
      onPose: (points, aspect) => {
        mine.points = points
        mine.aspect = aspect
        link.send(points, aspect, false, myHand())
        presence.update(points)
        meter.progress = presence.progress()
        setSeen(presence.state.present) // the store skips it when nothing changed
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
      raf = requestAnimationFrame(loop)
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
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      stop()
      link.close()
      setSeen(false)
    }
  }, [player, setSeen, meter])

  // In the meeting the computer gets the dot too: it has joined.
  const live = (otherHere && !computer) || (meeting && computer)
  return (
    <section className="tile" data-meeting={meeting} data-dissolved={transition === 'in' || transition === 'meet'} data-waiting={!together && !meeting} aria-label="The other hall, abstracted">
      <div className="tile__viewfinder" aria-hidden="true">
        <span className="tile__caption">CAM 01 · You</span>
        <span className="tile__caption tile__caption--remote">CAM 02 · {them}</span>
        <span className="tile__caption tile__caption--live">● Live</span>
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => (
          <span key={corner} className={`tile__bracket tile__bracket--${corner}`} />
        ))}
      </div>
      <figure className="tile__cam tile__cam--self">
        <canvas ref={selfCanvas} title="What the other hall sees of you" />
        <Cuts />
        <figcaption className="tile__label">You</figcaption>
      </figure>
      <figure className="tile__cam tile__cam--remote">
        <canvas ref={remoteCanvas} />
        <Cuts />
        <figcaption className="tile__label">
          {live && <span className="tile__live" aria-label="Live" />}
          {computer ? 'Computer' : 'Other hall'}
        </figcaption>
      </figure>
    </section>
  )
}

// The border along the two cut corners (top left, bottom right) in the
// meeting: the frame's own border stops where the corner is clipped off.
function Cuts() {
  return (
    <>
      <svg className="tile__cut tile__cut--start" viewBox="0 0 36 36" aria-hidden="true">
        <line x1="0" y1="36" x2="36" y2="0" />
      </svg>
      <svg className="tile__cut tile__cut--end" viewBox="0 0 36 36" aria-hidden="true">
        <line x1="0" y1="36" x2="36" y2="0" />
      </svg>
    </>
  )
}
