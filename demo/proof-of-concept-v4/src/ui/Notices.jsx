// Short messages in the middle of the screen that don't stop the game:
//
//   the other hall left            → "The computer takes over"
//   someone stepped up over there  → "Hall B has joined!"
//   the materials arrived (placer) → "A material has arrived"
// Just the one line.
//
// The first two come from GameState (`notice`), the last one from this turn.

import { useEffect, useRef, useState } from 'react'
import { useGame } from '../state/GameState'
import { hallName } from '../state/game'

const ARRIVED_MS = 3500

export function Notices({ placing }) {
  const { game, opponent, notice } = useGame()

  // "Materials have arrived": when this turn's materials reach the placer.
  const [arrived, setArrived] = useState(false)
  const was = useRef(placing)
  useEffect(() => {
    if (placing && !was.current) setArrived(true)
    was.current = placing
  }, [placing])
  useEffect(() => {
    if (!arrived) return
    const timer = setTimeout(() => setArrived(false), ARRIVED_MS)
    return () => clearTimeout(timer)
  }, [arrived])

  const them = hallName(opponent)
  let title
  if (notice === 'left') title = 'The computer takes over'
  else if (notice === 'joined') title = `${them} has joined!`
  else if (arrived && placing) title = game.materialIds.length === 1 ? 'A material has arrived' : 'Materials have arrived'
  else return null

  return (
    <div className="notice" role="status" key={title}>
      <strong>{title}</strong>
    </div>
  )
}
