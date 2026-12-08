// A house's moves as one strip of colour, first to last. From `step` on they
// haven't happened yet: dimmed.

import { colorOf } from '../data/houses'

export function Strip({ moves, step = moves.length }) {
  return (
    <span className="strip" aria-hidden="true">
      {moves.map((move, i) => (
        <span key={i} style={{ background: colorOf(move), opacity: i < step ? 1 : 0.18 }} />
      ))}
    </span>
  )
}
