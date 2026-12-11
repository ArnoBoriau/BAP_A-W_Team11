// Between two turns, on each screen, before the roles swap. One title each:
//
//   the giver   → 'reveal': the room, where the other hall put your material:
//                 who and where, short ("The other side placed your oak on the
//                 floor"), next
//                 to the material's swatch; the part is
//                 outlined in the house (App.jsx) and the camera turns to it.
//                 A bar runs out; then straight on: they already see the house
//                 they design in
//   the placer  → 'switch': "Now you choose for the other side", with the
//                 dots while the screen changes (from the house to the picker),
//                 over the particles of the move just placed, the same pixels
//                 as the particles screens (ParticleBackdrop.jsx)
//
// Only local timing (ui/useInterlude.js): the game itself has already moved
// on, so if the other hall is quick, their materials are simply there when it ends.

import { MATERIALS_BY_ID } from '../config/materials'
import { SURFACES_BY_ID } from '../config/room'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { PICKS } from '../state/game'
import { swatchStyle } from './swatch'
import { REVEAL_MS } from './useInterlude'
import { ParticleBackdrop } from './ParticleBackdrop'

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
    const part = /^[A-Z]{2}/.test(label) ? label : label[0].toLowerCase() + label.slice(1)
    return (
      <div className="interlude interlude--reveal" role="status">
        <header className="interlude__top">
          <span className="interlude__swatch" style={swatchStyle(material)} />
          <h2>
            {who} placed your {material.label.toLowerCase()} on the {part}
          </h2>
        </header>
        <span className="interlude__bar" style={{ '--duration': `${REVEAL_MS}ms` }} />
      </div>
    )
  }

  return (
    <div className="interlude interlude--switch" role="status">
      <ParticleBackdrop move={game.lastMove} />
      <div className="waiting__card">
        <h2>{next}</h2>
        <span className="waiting__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  )
}
