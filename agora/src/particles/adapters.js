// From the game's last move to a particles move.
// (Copied from tests/material-particles, where this file is the bridge.)
//
// The PoC doesn't have elements or material versions yet: a turn puts a
// material on a surface (a floor, a wall, a façade). Until the game uses the
// board's rooms and elements, this translates its last move:
//
//   PoC room   living, bathroom, bedroom, kitchen, hallway, outside
//   surface    floor → floor · wall → wall · façade → outside_wall
//              glass on a wall → the room's window (or opening): it filters
//              furniture → the room's piece it's most like (see furnitureElement)
//   material   the PoC id: its own reading (catalogue.js), or the hand-tuned one with the same id
//
// Used by ui/ParticlesScreen.jsx on every new placement. The seed comes from
// the move itself, so every particles screen shows exactly the same thing.

import { ROOMS_BY_ID } from './data/rooms.js'
import { particleMaterial } from './catalogue.js'
import { hashSeed } from './engine/random.js'
export { particleMaterial }
import { MATERIALS_BY_ID } from '../config/materials'

// Every game material has its own particle reading (particles/catalogue.js).
// The house's rooms (config/room.js) → a room the particles know.
const ROOM = { hall: 'hallway', office: 'living', landing: 'hallway', 'kids-room': 'children', storage: 'hallway', master: 'master', living: 'living', bathroom: 'bathroom', bedroom: 'master', kitchen: 'kitchen', hallway: 'hallway', outside: 'exterior' }

// v3: a material that has no place yet (picked, sent or received), for the
// turn's room. Same seed on both sides, so the giver's "sent" and the placer's
// "received" are the same field. `sent`: not the one the giver saw while
// choosing, so the laser that sends it really brings a new one.
export function fromPocMaterial(materialId, roomId, round, sent = false) {
  return { room: ROOM[roomId] ?? null, material: particleMaterial(materialId), seed: hashSeed(sent ? 'poc-sent' : 'poc-material', round, materialId) }
}

export function fromPocMove(lastMove, surface) {
  const room = ROOM[surface.roomId] ?? 'living'
  let element = surface.kind === 'floor' ? 'floor' : surface.facade ? 'outside_wall' : 'wall'
  if (surface.kind === 'furniture') element = furnitureElement(room, surface.id)
  else if (surface.kind === 'window' || MATERIALS_BY_ID[lastMove.materialId]?.through) {
    // a window, or glass through the wall: the room's filtering opening
    const opening = ROOMS_BY_ID[room].elements.find((e) => e.behaviour === 'filtering' && e.type === 'architectural')
    if (opening) element = opening.id
  }
  return {
    room,
    element,
    material: particleMaterial(lastMove.materialId),
    seed: hashSeed('poc', lastMove.round, lastMove.surfaceId),
  }
}

// A piece of furniture in the house (its set's name, Dining_Chair) → the
// particle room's element it's most like: the first of its candidates that
// room has. A piece none of them fits takes the room's first supporting
// piece of furniture (outside: the terrace).
const FURNITURE = [
  [/sofa/, ['sofa']],
  [/armchair/, ['armchair']],
  [/stool/, ['bar_stool']],
  [/bench/, ['bench']],
  [/chair/, ['dining_chair', 'armchair', 'bench', 'desk']],
  [/dining table/, ['dining_table', 'coffee_table']],
  [/coffee table/, ['coffee_table']],
  [/island/, ['kitchen_island']],
  [/counter/, ['countertop', 'cabinets']],
  [/tv|monitor/, ['tv_unit', 'desk', 'side_table']],
  [/desk/, ['desk', 'side_table']],
  [/table|barbecue/, ['dining_table', 'coffee_table', 'console_table', 'terrace']],
  [/bookcase|shelving|rail|basket/, ['bookshelf', 'open_shelving', 'shelf_system', 'toy_shelf', 'storage_unit', 'shoe_cabinet']],
  [/cabinet/, ['console_table', 'shoe_cabinet', 'storage_cabinet', 'cabinets']],
  [/wardrobe/, ['wardrobe']],
  [/nightstand/, ['nightstand']],
  [/bed/, ['bed']],
  [/rug/, ['rug', 'wall_finish', 'headboard']], // layering
  [/mirror/, ['mirror']],
  [/bathtub/, ['bathtub']],
  [/shower/, ['shower_screen']],
  [/vanity|toilet/, ['vanity', 'sink']],
  [/plant/, ['side_table', 'reading_corner', 'room_divider']],
]
export function furnitureElement(room, setName) {
  const elements = ROOMS_BY_ID[room]?.elements ?? []
  const has = (id) => elements.some((e) => e.id === id)
  const name = setName.replace(/_/g, ' ').toLowerCase()
  const candidates = FURNITURE.find(([test]) => test.test(name))?.[1] ?? []
  return (
    candidates.find(has) ??
    elements.find((e) => e.type === 'furniture' && e.behaviour === 'supporting')?.id ??
    elements.find((e) => e.type === 'furniture')?.id ??
    (has('terrace') ? 'terrace' : 'floor')
  )
}
