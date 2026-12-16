// Which interlude step this screen is in, after a placement (see ui/Interlude.jsx):
//   the giver  → 'sent' (only if the other hall was quick: "Your material is
//                 on its way" stays long enough to read), then 'reveal' (it
//                 ends on the house, where they design next)
//   the placer → 'switch' (from the house to the picker)
// Only local timing: the game itself has already moved on.

import { useLayoutEffect, useState } from 'react'
import { LASER } from '../config/laser'
import { isFinished } from '../state/game'

export const REVEAL_MS = 10000
export const SWITCH_MS = 3500
// "Your material is on its way" stays at least this long once it shows (after the scanner has played)
export const SENT_MIN_MS = 3500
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
      // 'sent' first: if the other hall placed it quickly, the "on its way"
      // screen (it shows once the scanner, LASER.out.total, is over) stays up
      // for SENT_MIN_MS. How long is left is worked out below, when it starts
      // (nothing left: it's skipped before it shows).
      if (move.giver === player) steps.push('sent', 'reveal')
      // The card of the roles swapping, "It's your turn to choose …" (Figma
      // 1003:64946), only when the screen really changes: to the picker. The
      // other way, to design, it comes after the reveal, and in the first turn
      // (no reveal) once the material has arrived: see useDesignCard below.
      if (!isFinished(game) && (game.giver === player || move.giver === player)) steps.push('switch')
      setState(steps.length ? { steps, i: 0, sentAt: game.sentAt } : null)
    }
  }

  const step = state?.steps[state.i] ?? null
  // Before the screen is painted, so a skipped step never shows.
  useLayoutEffect(() => {
    if (!step) return
    const next = () => setState((s) => (s && s.i + 1 < s.steps.length ? { ...s, i: s.i + 1 } : null))
    const ms = step === 'sent' ? LASER.out.total * 1000 + SENT_MIN_MS - (Date.now() - Date.parse(state.sentAt)) : DURATION[step]
    if (!(ms > 200)) return next() // (a sentAt that isn't a time: NaN: skipped too)
    const timer = setTimeout(next, ms)
    return () => clearTimeout(timer)
  }, [step, state])

  return step
}
