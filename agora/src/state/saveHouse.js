// Sends the house to the dev server after every placement, which saves it in
// Supabase for the archive (house-store.js). The whole house goes along each
// time, so a missed one is made up for by the next, and both windows sending
// the same one is harmless. The game never waits for it.

import { isFinished } from './game'

export function saveHouse(game) {
  if (new URLSearchParams(location.search).has('preview')) return // a test house isn't kept
  if (!game.moves.length || game.phase !== 'material') return // nothing new placed
  const { houseId: id, version, moves } = game
  fetch('/api/house', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, version, moves, finished: isFinished(game) }),
  }).catch(() => {})
}
