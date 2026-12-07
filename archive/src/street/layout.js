// Where everything stands on the street, in metres. The road runs along x; the
// houses stand on its north side, front doors to the road, oldest first:
//
//      1         2         3       (the next one)
//   ┌─────┐   ┌─────┐   ┌─────┐   ┌ ─ ─ ┐
//   └──▯──┘   └──▯──┘   └──▯──┘   └ ─ ─ ┘
//  ═══════════════════════════════════════════   road
//                           ▲ camera

import { FOOTPRINT } from '../house/config/room'

export const PLOT = { width: FOOTPRINT.width + 1.4, depth: FOOTPRINT.depth + 1.4, height: 0.35 }
export const LOT = PLOT.width + 5 // from one house to the next
export const houseX = (index) => index * LOT

const front = FOOTPRINT.centre[1] + PLOT.depth / 2
export const PAVEMENT = { width: 2.4, z: front + 1.5 + 1.2 }
export const ROAD = { width: 7, z: PAVEMENT.z + 1.2 + 3.5 }
export const FAR_PAVEMENT_Z = ROAD.z + 3.5 + 1.2

// How many houses on either side of the one you're at are really there: the
// rest is out of sight, so the street can get as long as it likes.
export const IN_SIGHT = { before: 5, after: 2 }

// The camera, standing at `x` along the street: across the road, looking back
// along the row. `back`: how much further away (narrow screens).
export const viewFrom = (x, back) => ({
  position: [x + 13 * back, 8 + 4 * back, FAR_PAVEMENT_Z + 20 * back],
  target: [x - 4 / back, 3.4, 2],
})

// Which house you were at (its number), to come back to after a visit.
export const place = { number: null }
