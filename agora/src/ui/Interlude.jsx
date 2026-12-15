// Between two turns, on each screen, before the roles swap. One title each:
//
//   the giver   → 'reveal' (after the last move only): the room, where the other hall put your material:
//                 "This is what the other hall changed with your material", a
//                 call-out on the part, which is outlined in the house
//                 (App.jsx) while the camera turns to it. A bar runs out;
//                 then straight on: they already see the house they design in
//   the placer  → 'switch': "It’s your turn to choose a material for the other hall", big, with
//                 the meeting's bar under it running out while the screen
//                 changes (from the house to the picker), over the particles
//                 of the move just placed, the same pixels as the particles
//                 screens (ParticleBackdrop.jsx). As in Figma 746:20235.
//
// Only local timing (ui/useInterlude.js): the game itself has already moved
// on, so if the other hall is quick, their materials are simply there when it ends.

import { useEffect, useState } from 'react'
import { useGame } from '../state/store'
import { PICKS, isFinished } from '../state/game'
import { REVEAL_MS, SWITCH_MS } from './useInterlude'
import { Callout } from './Callout'
import { DriftBackdrop } from './DriftBackdrop'
import { Logo } from './Logo'

const NUMBERS = {
  left: ['52 ▫ 456', '90 ▪ 512', '38 ▪ 612', '60 ▫ 766', '38 ▪ 453', '85 ▪ 816', '22 ▫ 268', '19 ▪ 585', '11 ▪ 113', '72 ▫ 161', '65 ▪ 309', '45 ▪ 600', '44 ▫ 745', '11 ▪ 824', '24 ▪ 779', '70 ▫ 522', '88 ▪ 631', '79 ▪ 950', '84 ▫ 690', '32 ▪ 929', '45 ▪ 513', '20 ▫ 650', '74 ▪ 221', '53 ▪ 667', '11 ▫ 702', '49 ▪ 602', '39 ▪ 813', '88 ▫ 245', '90 ▪ 576', '35 ▪ 351', '87 ▫ 480', '30 ▪ 442', '75 ▪ 480', '42 ▫ 806'],
  right: ['03 ▫ 499', '91 ▪ 601', '83 ▪ 625', '40 ▫ 148', '18 ▪ 114', '47 ▪ 235', '77 ▫ 588', '87 ▪ 218', '65 ▪ 836', '47 ▫ 320', '35 ▪ 314', '71 ▪ 929', '82 ▫ 544', '91 ▪ 701', '98 ▪ 814', '17 ▫ 659', '92 ▪ 781', '79 ▪ 790', '83 ▫ 966', '70 ▪ 852', '50 ▪ 259', '16 ▫ 865', '58 ▪ 315', '41 ▪ 419', '47 ▫ 655', '89 ▪ 369', '86 ▪ 670', '11 ▫ 637', '96 ▪ 415', '20 ▪ 414', '41 ▫ 212', '16 ▪ 752', '75 ▪ 848', '69 ▫ 577'],
}

function Countdown() {
  const [left, setLeft] = useState(Math.ceil(REVEAL_MS / 1000))
  useEffect(() => {
    const start = performance.now()
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((REVEAL_MS - (performance.now() - start)) / 1000))), 250)
    return () => clearInterval(timer)
  }, [])
  return <p>Your turn to design starts in {left} s</p>
}

// The card doesn't cut away when it's over: it stays this long while it lets go
// (the title and bar thin out, then the drifting pixels and the dark under them
// fade into the screen that comes next).
const LET_GO_MS = 900

export function Interlude({ step }) {
  const role = useGame((s) => s.role)
  const finished = useGame((s) => isFinished(s.game))
  const next = role === 'placer' ? 'It’s your turn to design' : `It’s your turn to choose ${PICKS === 1 ? 'a material' : 'materials'} for the other hall`

  // The card that just ended, still on screen while it lets go (adjusted while rendering).
  const [prev, setPrev] = useState({ step, next })
  const [leaving, setLeaving] = useState(null)
  if (step !== prev.step) {
    setPrev({ step, next })
    setLeaving(prev.step === 'switch' && !step ? prev.next : null)
  } else if (step === 'switch' && next !== prev.next) setPrev({ step, next })
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), LET_GO_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  if (!step && leaving) return <Switch next={leaving} leaving />
  if (!step || step === 'sent') return null // 'sent' is the giver's own screen, still on (GiveScreen.jsx)

  if (step === 'reveal') {
    return (
      <div className="interlude interlude--reveal" role="status">
        <Logo />
        <h2 className="reveal__title">
          This is what the other hall changed
          <br />
          with your material
        </h2>
        {Object.entries(NUMBERS).map(([side, lines]) => (
          <p key={side} className={`reveal__numbers reveal__numbers--${side}`} aria-hidden="true">
            {lines.join('\n')}
          </p>
        ))}
        <Callout label="Your material" name="reveal" run={405.1} drop={107.4} />
        {/* the last move has no turn after it: no countdown */}
        {!finished && (
          <div className="reveal__timer">
            <span className="reveal__bar" style={{ '--duration': `${REVEAL_MS}ms` }} />
            <Countdown />
          </div>
        )}
      </div>
    )
  }

  return <Switch next={next} />
}

// The roles swap: the title, and the bar under it running out, over the
// scanner's drifting pixels (the same as on the "on its way" screen).
function Switch({ next, leaving = false }) {
  const [startedAt] = useState(() => performance.now())
  return (
    <div className="interlude interlude--switch" data-leaving={leaving} role="status" style={{ '--brief': `${SWITCH_MS}ms` }}>
      <DriftBackdrop startedAt={startedAt} />
      <Logo />
      <h2 className="interlude__title interlude__title--big">{next}</h2>
      <div className="meeting__start">
        <span className="meeting__bar" aria-hidden="true">
          <i data-running="true" />
        </span>
        <p>Changing interfaces</p>
      </div>
    </div>
  )
}
