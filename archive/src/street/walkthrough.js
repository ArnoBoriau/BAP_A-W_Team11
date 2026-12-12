// The walk through a house, as in a video of a house for sale: up the path, in
// through the front door, through every room downstairs (hall, kitchen, living
// room, office), up the stairs, through every room upstairs (master bedroom,
// bathroom, kids room, storage), and out through the storage's sliding door
// onto the balcony, looking out: the way out of the house.
// One smooth line at walking pace, the camera at eye height looking where it
// goes. The same for every house: it's the same model (house/config/room.js;
// x east, z south: the road is south, y up, metres; the house's own, the
// street moves it along).

import * as THREE from 'three'
import { AREAS_BY_ID } from '../house/config/room'

const GROUND = 2.5 // eye height on the ground floor (its floor is at 0.96)
const UPPER = 5.1 // and upstairs (3.54)

// [x, y, z, the room you're coming into (for the caption)]. Every room, around
// the stairs (they stand in the living room, between x −2.4 and 0.4); a room
// with one door is a loop, in on one side of the door, out on the other.
const POINTS = [
  [6, 5.2, 16.5, null], // in front of the house
  [3.4, 3.6, 11.8],
  [2.3, 2.6, 8.4], // the front path
  [2.3, 2.4, 6.4], // up the steps
  [2.3, GROUND, 4.6, 'hall'], // in through the front door
  [2.3, GROUND, 2.8],
  [2.4, GROUND, 1], // the door at the back of the hall
  [3, GROUND, -1.6, 'kitchen'],
  [2.6, GROUND, -4],
  [0.2, GROUND, -4.6, 'living'],
  [-2.6, GROUND, -4],
  [-3.7, GROUND, -2.2],
  [-3.6, GROUND, 0.2], // west of the stairs
  [-2.4, GROUND, 1.1],
  [-1, GROUND, 1.2],
  [-0.35, GROUND, 2.4, 'office'], // through its door
  [-0.8, GROUND, 4.4],
  [-2.4, GROUND, 4.8],
  [-2.8, GROUND, 3],
  [-1.2, GROUND, 2.4],
  [-0.1, GROUND, 1.2, 'living'], // back out, east of the stairs
  [1, GROUND, 0.8],
  [1.3, GROUND, -0.3], // the foot of the stairs
  [0.4, GROUND + 0.1, -0.35, 'Stairs'], // up, westwards
  [-1, 3.8, -0.3],
  [-2.5, UPPER, -0.3, 'landing'],
  [-3.7, UPPER, -0.9],
  [-3.7, UPPER, -2.6, 'master'], // through its door
  [-2.6, UPPER, -4.6],
  [-1.4, UPPER, -6.2],
  [-3.4, UPPER, -6.6],
  [-4, UPPER, -4.2],
  [-3.6, UPPER, -1.8, 'landing'], // back out
  [-3.2, UPPER, 0.6],
  [-2.4, UPPER, 1.05], // past the stairwell
  [-0.8, UPPER, 1.05],
  [0.4, UPPER, 1.25],
  [1.5, UPPER, 1.2, 'bathroom'], // through its door
  [2.8, UPPER, 0.4],
  [2.6, UPPER, -1.2],
  [1.3, UPPER, -1],
  [1, UPPER, 0.6],
  [0.3, UPPER, 0.8, 'landing'], // back out
  [-0.65, UPPER, 1.3],
  [-0.7, UPPER, 2.6, 'kids-room'], // through its door
  [0.8, UPPER, 3.8],
  [2.6, UPPER, 4.6],
  [2.2, UPPER, 3],
  [0.6, UPPER, 2.5],
  [-0.1, UPPER, 2],
  [-0.15, UPPER, 1.25, 'landing'], // back out
  [-1.6, UPPER, 1.1],
  [-2.6, UPPER, 1.3],
  [-2.55, UPPER, 2.6, 'storage'], // through its door, down the aisle between the shelves
  [-2.45, UPPER, 4.4],
  [-2.45, UPPER, 5.9], // to the sliding door
  [-2.45, UPPER, 6.7, 'Balcony'], // just out through it, looking out over the railing
]
const SPEED = 1.5 // metres per second: walking, unhurried
const AHEAD = 2.6 // metres: where it looks, along the way
const EASE = 1 // seconds to get going, and to come to a stop (the pixels cover the rest)

const curve = new THREE.CatmullRomCurve3(
  POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  false,
  'centripetal',
)
const DIVISIONS = 2000
curve.arcLengthDivisions = DIVISIONS
const LENGTH = curve.getLength()
const lengths = curve.getLengths(DIVISIONS)
// How far along the line each point is (0…1).
const along = POINTS.map((_, i) => lengths[Math.round((i / (POINTS.length - 1)) * DIVISIONS)] / LENGTH)

// How long the walk takes, in seconds, start to finish.
export const WALK_SECONDS = LENGTH / SPEED + EASE

const captionOf = (id) => (id === null ? null : (AREAS_BY_ID[id]?.label ?? id))
const CAPTIONS = POINTS.map((p, i) => ({ at: along[i], text: p.length > 3 ? captionOf(p[3]) : undefined })).filter((c) => c.text !== undefined)

// Seconds at full speed that `s` seconds of walking come to, speeding up over
// the first EASE seconds.
const ramp = (s) => (s <= 0 ? 0 : s < EASE ? (s * s) / (2 * EASE) : s - EASE / 2)

// Where the camera is `seconds` into the walk through the house at `x` along
// the street: { position, target, caption, wide }. wide: 0 outside, 1 from
// the front door on (for a wider lens). Starting and stopping gently.
export function walkAt(seconds, x) {
  const t = THREE.MathUtils.clamp(seconds, 0, WALK_SECONDS)
  const walked = SPEED * (ramp(t) - ramp(t - (WALK_SECONDS - EASE)))
  const u = Math.min(1, walked / LENGTH)
  const position = curve.getPointAt(u)
  // where it'll be AHEAD metres on; near the end, on along the way it goes
  const ahead = curve.getPointAt(Math.min(1, u + AHEAD / LENGTH))
  const short = AHEAD - ahead.distanceTo(position)
  if (short > 0.01) ahead.addScaledVector(curve.getTangentAt(1), short)
  ahead.y = position.y + (ahead.y - position.y) * 0.6 - 0.12 // a little down, as people look
  const caption = CAPTIONS.findLast((c) => c.at <= u + 0.004)?.text ?? null
  const shift = (v) => [v.x + x, v.y, v.z]
  const wide = THREE.MathUtils.smoothstep(u, along[2], along[4])
  return { position: shift(position), target: shift(ahead), caption, wide }
}
