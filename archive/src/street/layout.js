// Where everything stands on the street, in metres. The road runs along x; the
// houses stand on its north side, front doors to the road, oldest first:
//
//      1         2         3       (the next one)
//   ┌─────┐   ┌─────┐   ┌─────┐   ┌ ─ ─ ┐
//   └──▯──┘   └──▯──┘   └──▯──┘   └ ─ ─ ┘
//  ═══════════════════════════════════════════   road
//                           ▲ camera

import { HANDHELD } from '../device'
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
export const IN_SIGHT = HANDHELD ? { before: 3, after: 1 } : { before: 5, after: 2 }

// The camera, standing at `x` along the street: across the road, looking back
// along the row. On a tall screen (a phone) higher up and more along the
// street, so the row runs up the screen.
const WIDE = { position: [13, 12, FAR_PAVEMENT_Z + 20], target: [-4, 3.4, 2] }
const TALL = { position: [27, 27, FAR_PAVEMENT_Z + 27], target: [-1, 2, 1] }
export const viewFrom = (x, aspect) => {
  const tall = Math.min(1, Math.max(0, (1.6 - aspect) / 1.1))
  const mix = (key) => WIDE[key].map((v, i) => v + (TALL[key][i] - v) * tall + (i ? 0 : x))
  return { position: mix('position'), target: mix('target') }
}

// Which house you were at (its number), to come back to after a visit.
export const place = { number: null }
