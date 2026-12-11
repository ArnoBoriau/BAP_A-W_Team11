// The walk through a house, as in a video of a house for sale: up the path, in
// through the front door, through every room downstairs, up the stairs, through
// the bedrooms, and back out the front, looking back at the house as you go.
// One smooth line at walking pace, the camera at eye height looking where it
// goes. The same for every house: it's the same model (house/config/room.js;
// x east, z south: the road is south, y up, metres; the house's own, the
// street moves it along).

import * as THREE from 'three'
import { AREAS_BY_ID, FOOTPRINT } from '../house/config/room'

const GROUND = 2.5 // eye height on the ground floor (its floor is at 0.96)
const UPPER = 5.1 // and upstairs (3.54)

// [x, y, z, the room you're coming into (for the caption)]
const POINTS = [
  [10, 8, 25, null], // out on the street
  [3.4, 4, 13],
  [2.3, 2.6, 8.4], // the front path
  [2.3, 2.4, 6.4], // up the steps
  [2.3, GROUND, 4.6, 'hall'], // in through the front door
  [2.3, GROUND, 2.8],
  [2.4, GROUND, 1], // the door at the back of the hall
  [3, GROUND, -1.6, 'kitchen'],
  [2.6, GROUND, -4],
  [0.2, GROUND, -4.6, 'living'],
  [-2.6, GROUND, -4],
  [-3.6, GROUND, -2.4],
  [-1.6, GROUND, -1.8],
  [0.9, GROUND, -1.7], // round to the foot of the stairs
  [1.4, GROUND, -0.6],
  [0.4, GROUND + 0.1, -0.3, 'Stairs'], // up, westwards
  [-1, 3.8, -0.3],
  [-2.5, UPPER, -0.3, 'landing'],
  [-3.7, UPPER, -0.9],
  [-3.7, UPPER, -2.6, 'master'], // through its door
  [-2.6, UPPER, -4.6],
  [-1.4, UPPER, -6.2],
  [-3.4, UPPER, -6.6],
  [-4, UPPER, -4.2],
  [-3.6, UPPER, -1.8], // back out onto the landing
  [-1.6, UPPER, 0.4],
  [-0.4, UPPER, 2.4, 'kids-room'], // through its door
  [1.2, UPPER, 3.6],
  [2.6, UPPER, 4.6],
  [2.4, 5.6, 8.2, null], // out through the front wall
  [4, 7.4, 16],
  [10, 8.6, 26],
]
const OUT = POINTS.findIndex((p) => p[1] === 5.6) // from here on, it looks back at the house

const SPEED = 1.15 // metres per second: walking, slowly
const AHEAD = 2.6 // metres: where it looks, along the way
const EASE = 3 // seconds to get going, and to come to a stop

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

const LOOK_BACK = new THREE.Vector3(FOOTPRINT.centre[0], 3, FOOTPRINT.centre[1])

// Seconds at full speed that `s` seconds of walking come to, speeding up over
// the first EASE seconds.
const ramp = (s) => (s <= 0 ? 0 : s < EASE ? (s * s) / (2 * EASE) : s - EASE / 2)

// Where the camera is `seconds` into the walk through the house at `x` along
// the street: { position, target, caption, wide }. wide: 0 outside, 1 inside
// (for a wider lens). Starting and stopping gently.
export function walkAt(seconds, x) {
  const t = THREE.MathUtils.clamp(seconds, 0, WALK_SECONDS)
  const walked = SPEED * (ramp(t) - ramp(t - (WALK_SECONDS - EASE)))
  const u = Math.min(1, walked / LENGTH)
  const position = curve.getPointAt(u)
  const ahead = curve.getPointAt(Math.min(1, u + AHEAD / LENGTH))
  ahead.y = position.y + (ahead.y - position.y) * 0.6 - 0.12 // a little down, as people look
  // On the way out it turns round to the house.
  const back = THREE.MathUtils.smoothstep(u, along[OUT] - 0.02, along[OUT] + 0.04)
  const target = ahead.lerp(LOOK_BACK, back)
  const caption = CAPTIONS.findLast((c) => c.at <= u + 0.004)?.text ?? null
  const shift = (v) => [v.x + x, v.y, v.z]
  const wide = THREE.MathUtils.smoothstep(u, along[2], along[4]) * (1 - THREE.MathUtils.smoothstep(u, along[OUT - 1], along[OUT + 1]))
  return { position: shift(position), target: shift(target), caption, wide }
}
