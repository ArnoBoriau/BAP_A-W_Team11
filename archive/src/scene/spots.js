// Where to stand to look at one part of the house (a wall, a floor, a piece of
// furniture…), as if you'd walked up to it: in its room at eye height, a few
// steps back, or outside for the outside of the house. For the house's history
// (ui/Visit.jsx): pick a move, see where it went.
// In the house's own metres (house/config/room.js: x east, z south, y up).

import * as THREE from 'three'
import { AREAS_BY_ID, FOOTPRINT, OUTSIDE_ID, SURFACES_BY_ID } from '../house/config/room'

const EYE = 1.6 // metres above the floor
const BACK = 2.6 // from what you look at, if the room has the space
const MARGIN = 0.35 // kept from the room's walls
const ABOVE_FLOOR = 0.9 // a room's eyeY is this far above its floor (room.js EYE_HEIGHT)
const OUT = 7 // metres out, for the outside of the house
// The way a room's wall (and its window) faces: into the room. Its side is
// the side of the room it's on.
const INTO = { North: [0, 1], South: [0, -1], East: [-1, 0], West: [1, 0] }

const centreOf = (box) => [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2)
const { clamp } = THREE.MathUtils

// { position, target, inside } for a surface's id. inside: standing in a room.
export function spotOf(surfaceId) {
  const surface = SURFACES_BY_ID[surfaceId]
  const centre = centreOf(surface.box)
  const room = surface.roomId !== OUTSIDE_ID && AREAS_BY_ID[surface.roomId]
  if (!room) return { ...outside(surface, centre), inside: false }

  const floor = room.eyeY - ABOVE_FLOOR
  const [cx, cy, cz] = centre
  let from // [x, z]
  let target = centre
  if (surface.side && INTO[surface.side]) {
    const [nx, nz] = INTO[surface.side]
    from = [cx + nx * BACK, cz + nz * BACK]
  } else if (surface.kind === 'floor') {
    // from a corner, looking down at the middle
    from = [room.x[1], room.z[1]]
    target = [cx, floor, cz]
  } else {
    // furniture: from the middle of the room
    const middle = [(room.x[0] + room.x[1]) / 2, (room.z[0] + room.z[1]) / 2]
    let [dx, dz] = [middle[0] - cx, middle[1] - cz]
    const length = Math.hypot(dx, dz)
    ;[dx, dz] = length > 0.3 ? [dx / length, dz / length] : [0, 1]
    from = [cx + dx * BACK, cz + dz * BACK]
    target = [cx, Math.min(cy, floor + 1.2), cz]
  }
  const position = [clamp(from[0], room.x[0] + MARGIN, room.x[1] - MARGIN), floor + EYE, clamp(from[1], room.z[0] + MARGIN, room.z[1] - MARGIN)]
  return { position, target, inside: true }
}

// Outside: out from the house in the way it faces (a façade), or away from
// the middle of the house (the roof, the terrace…), and a little above.
function outside(surface, [cx, cy, cz]) {
  let [dx, dz] = surface.facade ? INTO[surface.side].map((v) => -v) : [cx - FOOTPRINT.centre[0], cz - FOOTPRINT.centre[1]]
  const length = Math.hypot(dx, dz)
  ;[dx, dz] = length > 0.5 ? [dx / length, dz / length] : [0.45, 0.9] // the middle: from the street side
  const out = surface.kind === 'furniture' ? OUT / 2 : OUT
  return { position: [cx + dx * out, cy + (surface.kind === 'furniture' ? 1.6 : 3), cz + dz * out], target: [cx, cy, cz] }
}
