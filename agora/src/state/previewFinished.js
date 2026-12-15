// ?player=A&preview=finished: a test, so the end of a game can be looked at
// without playing one. The house is full but for one part, and a material is
// on its way to be placed there. This hall (A) is the giver, with the
// computer as the other hall: it places the last material after a few seconds,
// and then you see the whole end:
//   the reveal of the last move (10 s) → the finished house (10 s) → it goes
//   down → the next house comes up (the roles stay).
// Nothing is saved to the database from a preview (saveHouse.js).

import { DEFAULT_GLAZING, SURFACES } from '../config/room'
import { OFFERED } from '../config/materials'
import { initialGame } from './game'
import { useGame } from './store'

export const PREVIEW = new URLSearchParams(location.search).get('preview')

export function startPreview() {
  const plain = OFFERED.filter((m) => !m.through)
  const [filler, sent] = [plain[0], plain[1] ?? plain[0]]
  const last = [...SURFACES].reverse().find((s) => !DEFAULT_GLAZING[s.id])
  const config = Object.fromEntries(SURFACES.map((s) => [s.id, s.id === last.id ? null : filler.id]))
  useGame.getState().update({
    game: {
      ...initialGame,
      version: 2,
      round: 9,
      giver: 'A',
      phase: 'place',
      materialIds: [sent.id],
      sentAt: new Date().toISOString(),
      config,
      glazing: DEFAULT_GLAZING,
    },
    faked: true, // as if someone stood there
    computer: true, // the other hall is the computer
    brief: null,
    intro: false,
    last: { people: false, together: true, replaced: false }, // already together: no meeting, no intro
  })
}
