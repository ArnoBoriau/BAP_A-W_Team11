// Short messages in the middle of the screen that don't stop the game:
//
//   the other hall left            → "The other hall stepped away. The computer steps in"
//   someone stepped up over there  → "Someone joined in the other hall"
//   the materials arrived (placer) → "Material received" (MaterialLaser.jsx)
//   you sent yours (giver)         → "Material sent", the same backwards
// Just the one line, except for the material.
//
// The first two come from GameState (`notice`), the others from this turn.

import { useEffect, useRef, useState } from 'react'
import { LASER, laserStart } from '../config/laser'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { MaterialLaser } from './MaterialLaser'

export function Notices({ placing }) {
  const { game, notice, role, intro } = useGame(useShallow((s) => ({ game: s.game, notice: s.notice, role: s.role, intro: s.intro })))
  const sent = role === 'giver' && game.phase === 'place'
  const arriving = useMoment(placing, game.sentAt, LASER.in.total)
  const leaving = useMoment(sent, game.sentAt, LASER.out.total)

  let title
  if (notice === 'left') title = 'The other hall stepped away. The computer steps in'
  else if (notice === 'joined') title = 'Someone joined in the other hall'
  else if (arriving) return <MaterialLaser key={`in${game.round}`} mode="in" startedAt={arriving} materialIds={game.materialIds} round={game.round} />
  else if (leaving) return <MaterialLaser key={`out${game.round}`} mode="out" startedAt={leaving} materialIds={game.materialIds} round={game.round} />
  else return null

  return (
    <div className={`notice${intro ? ' notice--intro' : ''}`} role="status" key={title}>
      <strong>{title}</strong>
    </div>
  )
}

// Once `on` turns true: when the materials were sent (performance.now()), for
// `seconds` after that (shorter when it turns false again). Otherwise null.
function useMoment(on, sentAt, seconds) {
  const [since, setSince] = useState(null)
  const was = useRef(on)
  useEffect(() => {
    if (on && !was.current) setSince(laserStart(sentAt))
    was.current = on
  }, [on, sentAt])
  useEffect(() => {
    if (since === null) return
    const timer = setTimeout(() => setSince(null), since + seconds * 1000 - performance.now())
    return () => clearTimeout(timer)
  }, [since, seconds])
  return on ? since : null
}
