// The game itself, as pure data + a reducer. No React, no networking:
// GameState.jsx runs this in each window and keeps the windows in sync.
//
// Two halls, one player each, two different screens. Each turn has two steps:
//   1. the "giver" picks PICKS (1) materials for the other hall, out of the
//      OFFER (4) the game deals them this turn (a full-screen picker: the giver
//      doesn't see the room). See "The offer" below.
//   2. the "placer" gets those materials, uses ONE of them and chooses where
//      it goes: any part of the house, on any floor or outside
// The house starts as a drawing: no surface is filled in. Once every surface
// is, the house is finished (see isFinished).
// Then the roles swap and the next turn starts (see SWAP_ROLES).

import { DEFAULT_GLAZING, DEFAULT_ROOM_CONFIG, SURFACES, SURFACES_BY_ID, overlaps } from '../config/room'
import { MATERIALS_BY_ID, OFFERED } from '../config/materials'
import { CATEGORIES } from '../config/categories'
import { createRandom, hashSeed } from '../particles/engine/random'

export const PLAYERS = ['A', 'B']

// The channel the game state travels on: between the two player windows, and
// to every particles screen listening (ui/ParticlesScreen.jsx).
// Not v1's (or the one-room v2's): the game state has a different shape.
// v4's state has the offer's history (`seen`, `seed`), so it has its own channel too.
export const GAME_CHANNEL = 'poc4-house-game'

export const other = (player) => (player === 'A' ? 'B' : 'A')

// How many materials the giver sends each turn ("pick one material, the
// other hall dresses the house with it").
export const PICKS = 1

// How many materials the giver gets to choose from each turn.
export const OFFER = 4

// A fresh seed for the offer's randomness (a new game deals differently).
export const newSeed = () => Math.floor(Math.random() * 2 ** 32)

// A fresh id for a house: every game builds one, and the archive keeps it under
// this id (see state/saveHouse.js).
export const newHouseId = () => crypto.randomUUID()

// "a material" / "3 materials", for the copy that depends on PICKS.
export const materialsWord = (n) => (n === 1 ? 'a material' : `${n} materials`)

// true: giver and placer swap every turn, so both players get to do both.
// false: player A always gives, player B always places in their room.
export const SWAP_ROLES = true

// Each player's colour: their figure in the tile, and the pulse that calls
// the other player over. Kept to the A@W palette: agora. light blue and off-white.
export const COLORS = { A: '#9ec5ff', B: '#edeae4' }

export const initialGame = {
  houseId: newHouseId(), // like the seed: the first move settles it between the windows
  version: 0, // bumped on every change; the highest version wins between windows
  round: 1,
  giver: 'A', // who picks the material this turn
  phase: 'material', // 'material' | 'place'
  materialIds: [], // the materials sent this turn (PICKS of them)
  sentAt: null, // when they were sent (ISO time): every screen's laser starts from it (config/laser.js)
  config: DEFAULT_ROOM_CONFIG, // each surface's finish: { [surfaceId]: materialId | null }
  glazing: DEFAULT_GLAZING, // glass through the wall: { [surfaceId]: materialId } (see room.js)
  lastMove: null, // { round, giver, placer, materialIds, materialId, surfaceId } (materialId: the one used)
  // Every placement of this house, in order: the archive replays them.
  // [{ round, giver, placer, materialId, surfaceId, at, computer }]
  //   at        when (ISO time)
  //   computer  the hall the computer played ('A' | 'B'), or null: two people
  moves: [],
  // The offer (see offerFor): the seed it deals with, and the round each
  // category and material was last offered in (missing: never yet).
  // Two windows that load at once each start with their own seed; the first
  // move settles it (the higher version wins).
  seed: newSeed(),
  seen: { categories: {}, materials: {} },
}

export const placerOf = (game) => other(game.giver)

// The material you see on a surface: its glass if it has any, else its
// finish; null while it isn't filled in yet.
export const shownMaterialId = ({ config, glazing }, surfaceId) => glazing[surfaceId] ?? config[surfaceId] ?? null

// The surfaces that aren't filled in yet.
export const blanks = (game) => SURFACES.filter((s) => !shownMaterialId(game, s.id))

export const isFinished = (game) => blanks(game).length === 0

// Glass from another room in the same wall (e.g. a window seen from the
// façade side): a finish here goes around it, but there's no room for a
// second pane over it.
const glassFromElsewhere = ({ glazing }, surface) =>
  Object.keys(glazing).some((id) => {
    const glazed = SURFACES_BY_ID[id]
    return glazed.roomId !== surface.roomId && overlaps(surface, glazed)
  })

// Can this material go on this surface? Any material on any surface (glass
// on the floor, concrete on a chair: odd placements are part of the game).
// Two exceptions, neither about the material:
//   - a surface that's already filled in is final: nothing ever goes on top
//     of a placed material (no covering it, no swapping it).
//   - a wall opening that already holds another room's glass has no room for
//     a second pane.
export function fits(game, material, surface) {
  if (shownMaterialId(game, surface.id)) return false
  return !(material.through && glassFromElsewhere(game, surface))
}

// Can this material go anywhere in the house? (The giver only gets to give
// materials the placer can actually use.)
export function fitsHouse(game, material) {
  return !isFinished(game) && SURFACES.some((s) => fits(game, material, s))
}

// What a house looks like after a material goes on a surface. Pure; used for
// the real move and for the placer's preview, so the two always agree.
//   - a finish (oak, plaster…) goes on that side, closing that side's own glass.
//   - glass (a `through` material) opens that side's span through the whole
//     wall and fills it. The finish stays as it was, underneath.
// Glass from another room in the same wall is left alone: a room that's done
// stays done. A finish goes around it (see glassOpenings in room.js), and
// glass can't go over it (see fits).
export function applyPlacement({ config, glazing }, surfaceId, materialId) {
  const rest = { ...glazing }
  delete rest[surfaceId]
  if (MATERIALS_BY_ID[materialId].through) return { config, glazing: { ...rest, [surfaceId]: materialId } }
  return { config: { ...config, [surfaceId]: materialId }, glazing: rest }
}

// The offer: the OFFER materials the giver chooses from this turn.
//
// Random, but always a real choice, and over time everything comes by:
//   - each one from a different category, so it's never four greys from Stone
//   - categories take turns: the ones offered longest ago (or never) come
//     first, so all of them keep coming back
//   - within a category it works like a shuffled deck: a material that was
//     offered goes to the back, and only comes back once the others in its
//     category have been offered too. Offered is what counts, not picked, and
//     a material already in the house can be offered again later.
//   - only materials that fit somewhere in the house, and aren't hidden in Supabase
// Ties (all never offered, at the start) are broken by a random number seeded
// with the game's seed and the round, so it's a pure function of the game:
// both windows, and the reducer checking the move, deal the same four.
// Returns [{ materialId, category }], in category order (the order on screen).
export function dealOffer(game) {
  const seen = game.seen ?? { categories: {}, materials: {} }
  const random = createRandom(hashSeed('offer', game.seed ?? 0, game.round))
  // oldest first; never offered (0) before anything; equal ages in random order
  const byAge = (list, ages, id) =>
    list
      .map((x) => [ages[id(x)] ?? 0, random(), x])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map(([, , x]) => x)

  const usable = OFFERED.filter((m) => fitsHouse(game, m))
  const inCategory = (category) => usable.filter((m) => m.categories.includes(category))
  const categories = byAge(
    CATEGORIES.map((c) => c.id).filter((c) => inCategory(c).length > 0),
    seen.categories,
    (c) => c,
  )

  const offer = []
  const taken = (m) => offer.some((o) => o.materialId === m.id)
  for (const category of categories) {
    if (offer.length === OFFER) break
    const [material] = byAge(inCategory(category).filter((m) => !taken(m)), seen.materials, (m) => m.id)
    if (material) offer.push({ materialId: material.id, category })
  }
  // Fewer categories than OFFER fit: fill up with the longest-unseen of the rest.
  for (const material of byAge(usable.filter((m) => !taken(m)), seen.materials, (m) => m.id)) {
    if (offer.length === OFFER) break
    offer.push({ materialId: material.id, category: material.category })
  }

  const order = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, i]))
  return offer.sort((a, b) => order[a.category] - order[b.category])
}

// Just the ids of this turn's offer.
export const offerFor = (game) => dealOffer(game).map((o) => o.materialId)

// How many materials the giver sends this turn: PICKS, or fewer if the offer
// is smaller (fewer materials fit).
export const picksFor = (game) => Math.min(PICKS, offerFor(game).length)

// Who has to act right now (nobody once the house is finished).
export function activePlayer(game) {
  if (isFinished(game)) return null
  return game.phase === 'material' ? game.giver : placerOf(game)
}

export function reducer(game, action) {
  switch (action.type) {
    case 'sendMaterials': {
      if (game.phase !== 'material' || action.player !== game.giver) return game
      const ids = [...new Set(action.materialIds)]
      if (ids.length !== picksFor(game)) return game
      const offer = dealOffer(game)
      if (!ids.every((id) => offer.some((o) => o.materialId === id))) return game
      // The whole offer counts as seen, picked or not: it goes to the back of the deck.
      const seen = game.seen ?? { categories: {}, materials: {} }
      const stamp = (ids) => Object.fromEntries(ids.map((id) => [id, game.round]))
      return {
        ...game,
        version: game.version + 1,
        phase: 'place',
        materialIds: ids,
        sentAt: action.at ?? null,
        seen: {
          categories: { ...seen.categories, ...stamp(offer.map((o) => o.category)) },
          materials: { ...seen.materials, ...stamp(offer.map((o) => o.materialId)) },
        },
      }
    }

    case 'placeMaterial': {
      const placer = placerOf(game)
      if (game.phase !== 'place' || action.player !== placer) return game
      if (!game.materialIds.includes(action.materialId)) return game
      const surface = SURFACES_BY_ID[action.surfaceId]
      if (!surface) return game
      if (!fits(game, MATERIALS_BY_ID[action.materialId], surface)) return game
      // Placing the material ends the turn.
      return {
        ...game,
        ...applyPlacement(game, action.surfaceId, action.materialId),
        version: game.version + 1,
        round: game.round + 1,
        giver: SWAP_ROLES ? placer : game.giver,
        phase: 'material',
        materialIds: [],
        lastMove: {
          round: game.round,
          giver: game.giver,
          placer,
          materialIds: game.materialIds,
          materialId: action.materialId,
          surfaceId: action.surfaceId,
        },
        moves: [
          ...game.moves,
          {
            round: game.round,
            giver: game.giver,
            placer,
            materialId: action.materialId,
            surfaceId: action.surfaceId,
            at: action.at ?? null,
            computer: action.computer ?? null,
          },
        ],
      }
    }

    // A new game deals differently and builds another house: the seed and the
    // house's id come with the action, so both windows start the same one.
    case 'reset':
      return {
        ...initialGame,
        // a new house after a finished one: whoever gives next stays as it was
        giver: action.keepRoles ? game.giver : initialGame.giver,
        // the windows reset together: the same version, so neither one's next move is ignored
        version: Math.max(game.version + 1, action.version ?? 0),
        seed: action.seed ?? newSeed(),
        houseId: action.houseId ?? newHouseId(),
      }

    // A newer state arrived from the other window.
    case 'sync':
      return action.game.version > game.version ? action.game : game

    default:
      return game
  }
}
