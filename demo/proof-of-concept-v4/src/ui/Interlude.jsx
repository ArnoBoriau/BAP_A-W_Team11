// Between two turns, on each screen, before the roles swap. One title each:
//
//   the giver   → 'reveal': the room, where the other hall put your material
//                 ("This is what Hall B changed with your material"), with a
//                 bar that runs out; then straight on: they already see the
//                 house they design in
//   the placer  → 'switch': "It's your turn to choose a material", with the
//                 dots while the screen changes (from the house to the picker)
//
// Only local timing (ui/useInterlude.js): the game itself has already moved
// on, so if the other hall is quick, their materials are simply there when it ends.

import { useGame } from '../state/GameState'
import { PICKS, hallName } from '../state/game'
import { REVEAL_MS } from './useInterlude'

export function Interlude({ step }) {
  const { game, role } = useGame()
  if (!step) return null
  const next = role === 'placer' ? 'design' : PICKS === 1 ? 'choose a material' : 'choose materials'

  if (step === 'reveal') {
    const move = game.lastMove
    return (
      <div className="interlude interlude--reveal" role="status">
        <header className="interlude__top">
          <h2>This is what {hallName(move.placer)} changed with your {move.materialIds.length === 1 ? 'material' : 'materials'}</h2>
        </header>
        <span className="interlude__bar" style={{ '--duration': `${REVEAL_MS}ms` }} />
      </div>
    )
  }

  return (
    <div className="interlude interlude--switch" role="status">
      <div className="waiting__card">
        <h2>It’s your turn to {next}</h2>
        <span className="waiting__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  )
}
