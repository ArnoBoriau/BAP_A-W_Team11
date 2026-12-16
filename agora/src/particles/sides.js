// v3: what one hall's particles screen shows (?screen=particles&side=A).
// Each player has their own side, and it follows the turn as it happens:
//
//   giver picks a material     → the giver's side: that material, no form yet
//                                (of the three, the one clicked last)
//   giver sends them           → the placer's side receives them: the first
//                                one shows (the giver's keeps its last)
//   placer picks one, a place  → the placer's side: that material, in that element's form
//   placer places it           → both sides: the move as placed
//   nothing going on           → the last thing shown stays, and roams (render/canvas.js)
//
// `preview` is the latest pick this side's player made but didn't send yet
// ({ round, materialId, surfaceId }), sent by their window (GameState preview()).
// Sending and receiving come with a laser over the whole screen (`swoosh`: one
// id per laser, so it plays once; `mode` 'in' or 'out', as on the player screens,
// ui/MaterialLaser.jsx: they sweep together, see config/laser.js).
//
// A view is { key, move, status, swoosh?, mode? }: the screen only builds a new field when the
// key changes, so sending what you picked doesn't restart it.

import { SURFACES_BY_ID } from '../config/room'
import { PICKS, isFinished, materialsWord } from '../state/game'
import { fromPocMaterial, fromPocMove } from './adapters'

export function sideView(side, game, preview) {
  const last = game.lastMove
  const placed = last
    ? {
        key: `placed|${last.round}|${last.surfaceId}|${last.materialId}`,
        move: fromPocMove(last, SURFACES_BY_ID[last.surfaceId]),
      }
    : { key: null, move: null }

  if (isFinished(game)) return { ...placed, status: 'The house is finished' }

  const giving = game.giver === side
  const pick = preview?.round === game.round ? preview : null
  // A material without a place yet belongs to no room (the placer can put it anywhere).
  const material = (id, sent) => ({
    key: `${sent ? 'sent' : 'material'}|${game.round}|${id}`,
    move: fromPocMaterial(id, null, game.round, sent),
  })

  if (game.phase === 'material') {
    if (giving && pick?.materialId) return { ...material(pick.materialId), status: `You are choosing ${materialsWord(PICKS)}` }
    return { ...placed, status: giving ? `You are choosing ${materialsWord(PICKS)}` : `Waiting for ${materialsWord(PICKS)} from the other hall` }
  }

  // place phase: the materials are on their way to the placer
  const laser = { swoosh: `${game.houseId}|${game.round}`, mode: giving ? 'out' : 'in' }
  if (giving) return { ...material(game.materialIds[0], true), ...laser, status: 'Sent to the other hall' }
  const chosen = game.materialIds.includes(pick?.materialId) ? pick.materialId : game.materialIds[0]
  const surface = pick?.surfaceId && SURFACES_BY_ID[pick.surfaceId]
  if (surface) {
    const move = fromPocMove({ round: game.round, materialId: chosen, surfaceId: surface.id }, surface)
    // the same key as when it's placed there: placing it doesn't restart the field
    return { key: `placed|${game.round}|${surface.id}|${chosen}`, move, ...laser, status: 'You are trying a spot' }
  }
  return { ...material(chosen, true), ...laser, status: pick?.materialId ? 'You are trying a material' : 'Received from the other hall' }
}
