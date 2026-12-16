// Covers the room until both halls are playing, and again whenever one of
// them walks away (the game pauses, nothing is lost). One title, nothing else,
// with the ring or the dots when it waits on something:
//
//   the other hall plays with the computer → "Someone in the other hall builds alone. Step in?" (pulse + ring)
//   nobody here, the other hall is         → "Waiting for you" + "Someone in the other hall is waiting…" (pulse + ring)
//   nobody here (the start, or walked out) → "Step in, the challenge awaits" + "Another player is needed…" (ring), lobby 0 / 2
//   you're here, the other hall is empty   → "Waiting for the other hall" + "Another player
//                                            is needed at the other end of the hall."
//                                            (the computer joins after a while)
//   both here (or the computer joined)     → the meeting (Figma 731:16253, 731:16281):
//                                            both cameras big in the middle (PresenceTile),
//                                            "The other hall joined you" / "The computer
//                                            steps in with you" under them, and a bar filling
//                                            up: "You start together in a moment". Then it
//                                            fades out and the cameras go back to the corner.
//                                            (The gesture intro comes after it.)
//
// Into the meeting, the pulse turns into particles, and they form the two
// cameras where the tiles land in the middle; the tiles fade in where they are
// (Figma "Overgangen gebruiken tussen frames"; introParticles.js).
//
// The look (Figma, BAP - Design, 731:16125): the agora logo, a scanner target
// in the middle that breathes (Pulse.jsx), the title big under it in Michroma,
// one small line. It pulses faster when someone in the other hall is waiting
// (an invitation to step in); a ring round it fills while the camera makes
// sure you're really there. (P still pretends someone is here, for testing:
// see App.jsx.)

import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { layer } from './introParticles'
import { BRIEF_MS, FALLBACK_MS } from '../state/GameState'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { COLORS } from '../state/game'
import { Pulse } from './Pulse'
import { Logo } from './Logo'
import cardLeft from '../assets/hud/waiting/lobby/card-left.svg'
import cardRight from '../assets/hud/waiting/lobby/card-right.svg'
import effectsBackground from '../assets/hud/waiting/effects-background.svg'
import ring1 from '../assets/hud/waiting/lobby/ring1.png'
import ring2 from '../assets/hud/waiting/lobby/ring2.png'
import ring3 from '../assets/hud/waiting/lobby/ring3.png'
import ring4 from '../assets/hud/waiting/lobby/ring4.png'

// The meeting's start (seconds): the pulse's particles turn a moment, then form the cameras, then the tiles show.
// The pulse fades out as its particles fade in (about 0.7 s), they turn a
// moment, flow into the two cameras, and the cameras fade in as they settle.
const MEET = { cameras: 1.0, shown: 3.0, dissolve: 1.6 }

export function WaitingScreen() {
  const { player, opponent, link, peerOnline, peerHere, here, otherHere, computer, replaced, together, meter, meeting } = useGame(useShallow((s) => ({ player: s.player, opponent: s.opponent, link: s.link, here: s.here, peerOnline: s.peerOnline, peerHere: s.peerHere, otherHere: s.otherHere, computer: s.computer, replaced: s.replaced, together: s.together, meter: s.meter, meeting: s.meeting })))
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

  // The meeting starts: the pulse's rings as particles, then the cameras.
  useEffect(() => {
    if (!meetings) return
    const store = useGame.getState
    const particles = layer()
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    particles.pulse(innerWidth / 2, innerHeight / 2 - 7.24 * rem, 18.6 * rem) // where .pulse is (index.css)
    store().setTransition('meet')
    const ctx = gsap.context(() => {
      // once the tiles have glided to the middle (index.css .tile: 0.9 s)
      gsap.delayedCall(MEET.cameras, () => {
        const cams = [...document.querySelectorAll('.tile__cam')]
        particles.cameras(cams.map((cam) => cam.getBoundingClientRect()))
      })
      gsap.delayedCall(MEET.shown, () => {
        store().setTransition(null)
        particles.fadeOut(MEET.dissolve)
      })
    })
    return () => {
      ctx.revert()
      if (store().transition === 'meet') {
        store().setTransition(null)
        particles.fadeOut(0.4)
      }
    }
  }, [meetings])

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
  // The lobby card: real people at their screens (the computer isn't one).
  const lobby = (here ? 1 : 0) + (link === 'open' && peerOnline && peerHere ? 1 : 0)
  const other = replaced
    ? ['Playing', 'Other hall · alone']
    : peerHere && link === 'open'
      ? ['Ready', 'Other hall · person']
      : link === 'offline' && !computer // 'connecting' (the first moments) is not "no signal": it says empty
        ? ['Offline', 'Other hall · no signal']
        : ['Waiting', 'Other hall · empty']
  let title
  let line = null
  let showRing = false
  let pulsing = false
  let countdown = false

  if (brief === 'computer') title = 'The computer has joined'
  else if (brief === 'arrived') title = 'You joined the other hall'
  else if (brief) title = 'The other hall has joined'
  else if (replaced) {
    title = 'Someone in the other hall is building alone. Step in?'
    showRing = !here
    pulsing = !here
  } else if (!computer && link === 'offline' && here) title = 'The other hall is out of reach for now'
  else if (!here && otherHere && !computer) {
    // a person stands in the other hall and waits for you
    title = 'Waiting for you'
    line = 'Someone in the other hall is waiting. Step in front of the screen.'
    showRing = true
    pulsing = true
  } else if (!here) {
    // Where it starts (and after a refresh): the lobby, still empty.
    title = 'Step in, the challenge awaits'
    line = 'Another player is needed in the other hall.'
    showRing = true
    countdown = true
    pulsing = true // nobody in front of the screen (also: walked out mid-game): the ring beats faster, to be stepped into
  } else {
    title = 'Waiting for the other hall'
    line = 'Another player is needed in the other hall.'
    countdown = !computer
  }

  // While the meeting is up the lobby fades out as it was, it doesn't turn
  // into the next state's texts on the way.
  const [scene, setScene] = useState({ title, line, showRing, countdown })
  if (!brief && (scene.title !== title || scene.line !== line || scene.showRing !== showRing || scene.countdown !== countdown)) {
    setScene({ title, line, showRing, countdown })
  }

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
      <Logo />
      <div className="scene" aria-hidden={!!brief}>
        <Pulse ref={ring} progress={scene.showRing} />
        <div className="lobby" aria-label={`${lobby} of 2 players in the lobby`}>
          <img className="lobby__frame" src={cardLeft} alt="" />
          <p className="lobby__label">Players in lobby</p>
          <p className="lobby__count">
            {lobby} <span>/</span> <span>2</span>
          </p>
        </div>
        <div className="hall" data-empty={other[0] === 'Waiting'}>
          <div className="hall__rings" aria-hidden="true">
            <img src={ring1} alt="" />
            <img src={ring2} alt="" />
            <img src={ring3} alt="" />
            <img src={ring4} alt="" />
          </div>
          <i className="hall__stem" aria-hidden="true" />
          <div className="hall__card">
            <img className="hall__frame" src={cardRight} alt="" />
            <p className="hall__label">{other[0]}</p>
            <p className="hall__value">{other[1]}</p>
          </div>
        </div>
        <div className="waiting__text">
          <h2 className="waiting__title">{scene.title}</h2>
          {scene.line && <p className="waiting__line">{scene.line}</p>}
        </div>
        {scene.countdown && (
          <div className="fallback" style={{ '--fallback': `${FALLBACK_MS}ms` }}>
            <span className="fallback__bar" aria-hidden="true">
              <i data-running={here} />
            </span>
            <p>Nobody joins? You play with the computer</p>
          </div>
        )}
      </div>
      {brief && (
        <div className="meeting" key={meetings}>
          <img className="meeting__backdrop" src={effectsBackground} alt="" />
          <div className="meeting__text">
            <h2 className="meeting__title">{title}</h2>
            <div className="meeting__start">
              <span className="meeting__bar" aria-hidden="true">
                <i data-running={meeting} />
              </span>
              <p>The challenge starts in a moment</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
