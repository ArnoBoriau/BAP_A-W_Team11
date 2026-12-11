// Covers the room until both halls are playing, and again whenever one of
// them walks away (the game pauses, nothing is lost). One title, nothing else,
// with the ring or the dots when it waits on something:
//
//   the other hall plays with the computer → "Someone on the other side builds alone. Step in?" (pulse + ring)
//   nobody here, the other hall is         → "Someone on the other side is waiting. Step in?" (pulse + ring)
//   nobody here                            → "Step in, there’s a house to build" (ring)
//   you're here, the other hall is empty   → "Waiting for someone on the other side" (dots)
//                                            (the computer joins after a while)
//   both here (or the computer joined)     → the meeting (Figma 731:16253, 731:16281):
//                                            both cameras big in the middle (PresenceTile),
//                                            "The other side joined you" / "The computer
//                                            steps in with you" under them, and a bar filling
//                                            up: "You start together in a moment". Then it
//                                            fades out and the cameras go back to the corner.
//                                            (After the gesture intro, if that's playing.)
//
// The pulse (from tests/pulse-presence) breathes in the other hall's colour:
// an invitation to come closer, because someone is waiting on the other side.
// The ring fills while the camera makes sure you're really there.
// (P still pretends someone is here, for testing: see App.jsx.)
// Behind it all, drifting constellations in the mood of the material placed
// last (Constellation.jsx).

import { useEffect, useRef, useState } from 'react'
import { BRIEF_MS } from '../state/GameState'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { COLORS } from '../state/game'
import { Constellation } from './Constellation'

export function WaitingScreen() {
  const { game, player, opponent, link, here, otherHere, computer, replaced, together, meter, meeting } = useGame(useShallow((s) => ({ game: s.game, player: s.player, opponent: s.opponent, link: s.link, here: s.here, otherHere: s.otherHere, computer: s.computer, replaced: s.replaced, together: s.together, meter: s.meter, meeting: s.meeting })))
  // The brief that was on last: it stays while the screen fades out, so the
  // text doesn't jump to "Waiting…" on the way out.
  const live = useGame((s) => s.brief)
  const [last, setLast] = useState(live)
  if (live && live !== last) setLast(live)
  const brief = live ?? (together ? last : null)
  // Each meeting fills its bar from the start.
  const [meetings, setMeetings] = useState(0)
  const [wasMeeting, setWasMeeting] = useState(meeting)
  if (meeting !== wasMeeting) {
    setWasMeeting(meeting)
    if (meeting) setMeetings((n) => n + 1)
  }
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

  if (brief === 'computer') title = 'The computer steps in with you'
  else if (brief === 'arrived') title = 'You joined the other side'
  else if (brief) title = 'The other side joined you'
  else if (replaced) {
    title = 'Someone on the other side builds alone. Step in?'
    showRing = !here
    pulsing = !here
  } else if (!computer && link !== 'open' && here) title = 'The other side is out of reach for now'
  else if (!here && otherHere && !computer) {
    title = 'Someone on the other side is waiting. Step in?'
    showRing = true
    pulsing = true
  } else if (!here) {
    title = 'Step in, there’s a house to build'
    showRing = true
  } else title = 'Waiting for someone on the other side'

  return (
    <div
      className="waiting"
      data-open={open}
      data-pulsing={pulsing}
      data-meeting={!!brief}
      style={{ '--glow': COLORS[opponent], '--me': COLORS[player], '--brief': `${BRIEF_MS}ms` }}
      aria-hidden={!open}
      inert={!open}
      role="status"
    >
      <Constellation active={open} materialId={game.lastMove?.materialId} />
      <div className="waiting__pulse" />
      {brief ? (
        <div className="meeting" key={meetings}>
          <h2 className="meeting__title">{title}</h2>
          <div className="meeting__start">
            <span className="meeting__bar" aria-hidden="true">
              <i data-running={meeting} />
            </span>
            <p>You start together in a moment</p>
          </div>
        </div>
      ) : (
        <div className="waiting__card">
          {showRing ? (
            <svg ref={ring} className="waiting__ring" viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="20" pathLength="1" />
              <circle cx="24" cy="24" r="20" pathLength="1" />
            </svg>
          ) : (
            <span className="waiting__dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          <h2>{title}</h2>
        </div>
      )}
    </div>
  )
}
