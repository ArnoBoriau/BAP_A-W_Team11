// Which interlude step this screen is in, after a placement (see ui/Interlude.jsx):
//   the giver  → 'reveal' (it ends on the house, where they design next)
//   the placer → 'switch' (from the house to the picker)
// Only local timing: the game itself has already moved on.

import { useEffect, useRef, useState } from 'react'
import { LASER, laserStart } from '../config/laser'
import { isFinished } from '../state/game'

export const REVEAL_MS = 10000
export const SWITCH_MS = 3500
const DURATION = { reveal: REVEAL_MS, switch: SWITCH_MS }

export function useInterlude(game, player) {
  const [state, setState] = useState(null) // { steps, i }
  const [prev, setPrev] = useState(game) // the state this window saw before this one

  // Adjusted while rendering, when a new game state comes in.
  if (game !== prev) {
    setPrev(game)
    const move = game.lastMove
    if (!move) setState(null) // a new house
    // Only a turn this window saw happen: not the state a window gets when it
    // opens mid-game (it starts from version 0).
    else if (prev.version > 0 && prev.round === move.round && game.round !== prev.round) {
      const steps = []
      if (move.giver === player) steps.push('reveal')
      // The card of the roles swapping, "It's your turn to choose …" (Figma
      // 1003:64946), only when the screen really changes: to the picker. The
      // other way, to design, it comes after the reveal, and in the first turn
      // (no reveal) once the material has arrived: see useDesignCard below.
      if (!isFinished(game) && (game.giver === player || move.giver === player)) steps.push('switch')
      setState(steps.length ? { steps, i: 0 } : null)
    }
  }

  const step = state?.steps[state.i] ?? null
  useEffect(() => {
    if (!step) return
    const timer = setTimeout(
      () => setState((s) => (s && s.i + 1 < s.steps.length ? { ...s, i: s.i + 1 } : null)),
      DURATION[step],
    )
    return () => clearTimeout(timer)
  }, [step, state])

  return step
}

// Designing next: once the material has arrived ("Material received", the
// scanner, has played), the card "It's your turn to design" (Figma 1003:68023)
// for SWITCH_MS, then the room is yours. Not when a window opens mid-turn.
export function useDesignCard(placing, sentAt) {
  const [at, setAt] = useState(null) // when the card comes (performance.now())
  const [on, setOn] = useState(false)
  const was = useRef(placing)
  useEffect(() => {
    if (placing && !was.current) setAt(laserStart(sentAt) + LASER.in.total * 1000)
    was.current = placing
  }, [placing, sentAt])
  useEffect(() => {
    if (at === null) return
    const wait = Math.max(0, at - performance.now())
    const start = setTimeout(() => setOn(true), wait)
    const end = setTimeout(() => {
      setOn(false)
      setAt(null)
    }, wait + SWITCH_MS)
    return () => {
      clearTimeout(start)
      clearTimeout(end)
    }
  }, [at])
  return on
}
