// Covers the room until both halls are playing, and again whenever one of
// them walks away (the game pauses, nothing is lost). One title, nothing else,
// with the ring or the dots when it waits on something:
//
//   the other hall plays with the computer → "Jump in! Hall A is playing alone" (pulse + ring)
//   nobody here, the other hall is         → "Come closer" (pulse + ring)
//   nobody here                            → "Step in front of the screen" (ring)
//   you're here, the other hall is empty   → "Waiting for the other person" (dots)
//                                            (the computer joins after a while)
//   both here (or the computer joined)     → the brief: "Hall B has joined!" /
//                                            "The computer has joined!", then it fades out
//
// The pulse (from tests/pulse-presence) breathes in the other hall's colour:
// an invitation to come closer, because someone is waiting on the other side.
// The ring fills while the camera makes sure you're really there.
// (P still pretends someone is here, for testing: see App.jsx.)
// Behind it all, drifting constellations in the mood of the material placed
// last (Constellation.jsx).

import { useEffect, useRef, useState } from 'react'
import { useGame } from '../state/GameState'
import { COLORS } from '../state/game'
import { Constellation } from './Constellation'

export function WaitingScreen() {
  const { game, player, opponent, link, here, otherHere, computer, replaced, together, meter } = useGame()
  // The brief that was on last: it stays while the screen fades out, so the
  // text doesn't jump to "Waiting…" on the way out.
  const live = useGame().brief
  const [last, setLast] = useState(live)
  if (live && live !== last) setLast(live)
  const brief = live ?? (together ? last : null)
  const ring = useRef(null)

  // The "we see you, hold still" ring fills with the dwell timer. Straight
  // to the DOM every frame, no React render.
  useEffect(() => {
    let raf
    const loop = () => {
      ring.current?.style.setProperty('--progress', meter.progress.toFixed(3))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [meter])

  const open = !together || !!live
  let title
  let showRing = false
  let pulsing = false

  if (brief === 'computer') title = 'No one there yet, so the computer will build with you for now'
  else if (brief === 'arrived') title = 'Welcome in. Someone on the other side was hoping you’d come'
  else if (brief) title = 'Someone just joined you from the other side'
  else if (replaced) {
    title = 'Someone on the other side is building alone. Step in and join them'
    showRing = !here
    pulsing = !here
  } else if (!computer && link !== 'open' && here) title = 'Can’t reach the other hall'
  else if (!here && otherHere && !computer) {
    title = 'Someone on the other side would like to build with you'
    showRing = true
    pulsing = true
  } else if (!here) {
    title = 'Step in, we’ve been waiting for you'
    showRing = true
  } else title = 'Waiting for someone on the other side. Take your time'

  return (
    <div
      className="waiting"
      data-open={open}
      data-pulsing={pulsing}
      style={{ '--glow': COLORS[opponent], '--me': COLORS[player] }}
      aria-hidden={!open}
      inert={!open}
      role="status"
    >
      <Constellation active={open} materialId={game.lastMove?.materialId} />
      <div className="waiting__pulse" />
      <div className="waiting__card">
        {showRing ? (
          <svg ref={ring} className="waiting__ring" viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="20" pathLength="1" />
            <circle cx="24" cy="24" r="20" pathLength="1" />
          </svg>
        ) : (
          !brief && (
            <span className="waiting__dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )
        )}
        <h2>{title}</h2>
      </div>
    </div>
  )
}
