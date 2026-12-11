// Between two turns, on each screen, before the roles swap. One title each:
//
//   the giver   → 'reveal': the room, where the other hall put your material:
//                 who and where, short ("The other side placed your oak on the
//                 floor"), next
//                 to the material's swatch; the part is
//                 outlined in the house (App.jsx) and the camera turns to it.
//                 A bar runs out; then straight on: they already see the house
//                 they design in
//   the placer  → 'switch': "Now you choose for the other side", big, with
//                 the meeting's bar under it running out while the screen
//                 changes (from the house to the picker), over the particles
//                 of the move just placed, the same pixels as the particles
//                 screens (ParticleBackdrop.jsx). As in Figma 746:20235.
//
// Only local timing (ui/useInterlude.js): the game itself has already moved
// on, so if the other hall is quick, their materials are simply there when it ends.

import { MATERIALS_BY_ID } from '../config/materials'
import { SURFACES_BY_ID } from '../config/room'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { PICKS } from '../state/game'
import { swatchStyle } from './swatch'
import { REVEAL_MS, SWITCH_MS } from './useInterlude'
import { ParticleBackdrop } from './ParticleBackdrop'

// For the middle of a sentence: "Polyethylene terephthalate glycol (PETG)" →
// "polyethylene terephthalate glycol (PETG)", "North wall" → "north wall".
// Only the first letter, and not when it starts an abbreviation ("TV", "PVC").
const lower = (label) => (/^[A-Z]{2}/.test(label) ? label : label[0].toLowerCase() + label.slice(1))

export function Interlude({ step }) {
  const { game, role, computer } = useGame(useShallow((s) => ({ game: s.game, role: s.role, computer: s.computer })))
  if (!step) return null
  const next = role === 'placer' ? 'Now you place what they send' : `Now you choose ${PICKS === 1 ? '' : 'materials '}for the other side`

  if (step === 'reveal') {
    const move = game.lastMove
    const material = MATERIALS_BY_ID[move.materialId]
    const who = computer ? 'The computer' : 'The other side'
    // "north wall", "floor", "north façade" (without the rooms behind it: the outline shows which), "dining chairs", "TV"
    const label = SURFACES_BY_ID[move.surfaceId].label.replace(/ \(.*\)$/, '')
    const part = lower(label)
    return (
      <div className="interlude interlude--reveal" role="status">
        <header className="interlude__top">
          <span className="interlude__swatch" style={swatchStyle(material)} />
          <h2 className="interlude__title">
            {who} placed your {lower(material.label)} on the {part}
          </h2>
        </header>
        <span className="interlude__bar" style={{ '--duration': `${REVEAL_MS}ms` }} />
      </div>
    )
  }

  return (
    <div className="interlude interlude--switch" role="status" style={{ '--brief': `${SWITCH_MS}ms` }}>
      <ParticleBackdrop move={game.lastMove} />
      <p className="pick__logo" aria-hidden="true">
        agora<span>.</span>
      </p>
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
