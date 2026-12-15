// Between two turns, on each screen, before the roles swap. One title each:
//
//   the giver   → 'reveal': the room, where the other hall put your material:
//                 "This is what the other hall changed with your material", a
//                 call-out on the part, which is outlined in the house
//                 (App.jsx) while the camera turns to it. A bar runs out;
//                 then straight on: they already see the house they design in
//   the placer  → 'switch': "Now you choose for the other hall", big, with
//                 the meeting's bar under it running out while the screen
//                 changes (from the house to the picker), over the particles
//                 of the move just placed, the same pixels as the particles
//                 screens (ParticleBackdrop.jsx). As in Figma 746:20235.
//
// Only local timing (ui/useInterlude.js): the game itself has already moved
// on, so if the other hall is quick, their materials are simply there when it ends.

import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { PICKS } from '../state/game'
import { REVEAL_MS, SWITCH_MS } from './useInterlude'
import { ParticleBackdrop } from './ParticleBackdrop'
import { Logo } from './Logo'

const NUMBERS = {
  left: ['52 ▫ 456', '90 ▪ 512', '38 ▪ 612', '60 ▫ 766', '38 ▪ 453', '85 ▪ 816', '22 ▫ 268', '19 ▪ 585', '11 ▪ 113', '72 ▫ 161', '65 ▪ 309', '45 ▪ 600', '44 ▫ 745', '11 ▪ 824', '24 ▪ 779', '70 ▫ 522', '88 ▪ 631', '79 ▪ 950', '84 ▫ 690', '32 ▪ 929', '45 ▪ 513', '20 ▫ 650', '74 ▪ 221', '53 ▪ 667', '11 ▫ 702', '49 ▪ 602', '39 ▪ 813', '88 ▫ 245', '90 ▪ 576', '35 ▪ 351', '87 ▫ 480', '30 ▪ 442', '75 ▪ 480', '42 ▫ 806'],
  right: ['03 ▫ 499', '91 ▪ 601', '83 ▪ 625', '40 ▫ 148', '18 ▪ 114', '47 ▪ 235', '77 ▫ 588', '87 ▪ 218', '65 ▪ 836', '47 ▫ 320', '35 ▪ 314', '71 ▪ 929', '82 ▫ 544', '91 ▪ 701', '98 ▪ 814', '17 ▫ 659', '92 ▪ 781', '79 ▪ 790', '83 ▫ 966', '70 ▪ 852', '50 ▪ 259', '16 ▫ 865', '58 ▪ 315', '41 ▪ 419', '47 ▫ 655', '89 ▪ 369', '86 ▪ 670', '11 ▫ 637', '96 ▪ 415', '20 ▪ 414', '41 ▫ 212', '16 ▪ 752', '75 ▪ 848', '69 ▫ 577'],
}

export function Interlude({ step, anchorRef }) {
  const { game, role } = useGame(useShallow((s) => ({ game: s.game, role: s.role })))
  if (!step) return null
  const next = role === 'placer' ? 'Now you place what they send' : `Now you choose ${PICKS === 1 ? '' : 'materials '}for the other hall`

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
        <div className="reveal__callout" ref={anchorRef} aria-hidden="true">
          <svg className="reveal__target" viewBox="0 0 33 33">
            <path d="M 0 7.5 L 0 0 L 7.5 0 M 25.5 0 L 33 0 L 33 7.5 M 0 25.5 L 0 33 L 7.5 33 M 25.5 33 L 33 33 L 33 25.5" />
            <circle cx="16.5" cy="16.5" r="2.8" />
          </svg>
          <svg className="reveal__line" viewBox="0 0 405.1 107.4">
            <path d="M 405.1 0 L 347.56 107.4 L 0 107.4" pathLength="1" />
          </svg>
          <p className="reveal__tag">
            <svg viewBox="0 0 185.1 46.7" aria-hidden="true">
              <path d="M 0 0 L 185.1 0 L 185.1 35.4 L 172.9 46.7 L 0 46.7 Z" />
              <rect width="185.1" height="4.2" />
              <rect width="8.5" height="46.7" />
            </svg>
            Your material
          </p>
        </div>
        <div className="reveal__timer">
          <span className="reveal__bar" style={{ '--duration': `${REVEAL_MS}ms` }} />
          <p>Next up: your turn to design</p>
        </div>
      </div>
    )
  }

  return (
    <div className="interlude interlude--switch" role="status" style={{ '--brief': `${SWITCH_MS}ms` }}>
      <ParticleBackdrop move={game.lastMove} />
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
