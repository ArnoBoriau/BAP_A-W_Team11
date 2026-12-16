const HERO = [0.79, 2.6, -1.52]

const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10)
const snap = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x))
const EASE = { smooth, snap, spline: (x) => x }

const REF = 22.7

const walk = (t, cam, at, fov) => {
  const dx = cam[0] - at[0]
  const dy = cam[1] - at[1]
  const dz = cam[2] - at[2]
  const length = Math.hypot(dx, dy, dz)
  return [t, Math.atan2(dx, dz), Math.acos(dy / length), length / REF, at, 0, fov, 'spline', 1]
}

const KEYS = [
  [0, -0.35, 1.4, 1.25, HERO, 0, 35, 'smooth'],
  [1.4, -0.1, 1.38, 1.1, HERO, 0, 35, 'spline'],
  [4, 0.35, 1.3, 0.95, [0.8, 2.5, -1.5], 0, 36, 'spline'],
  [6.6, 0.75, 1.25, 0.85, [0.6, 2.4, -0.8], 0, 38, 'spline'],
  [9, 0.55, 1.3, 0.7, [0.8, 2.3, 0.5], 0, 40, 'spline'],
  [11, 0.3, 1.4, 0.45, [-0.5, 3, 4], 0, 40, 'spline', 0.5],
  [12.4, 0.05, 1.5, 0.2, [-1.5, 3.6, 6], -0.04, 40, 'spline', 1],
  walk(13.8, [-2.5, 5.5, 10.2], [-2.5, 4.6, 6.5], 46),
  walk(14.8, [-2.5, 5.45, 8.4], [-2.5, 4, 4.5], 46),
  walk(15.6, [-2.5, 5.4, 6.4], [-2.5, 3.9, 2.6], 48),
  walk(16.5, [-2.5, 5.35, 4.4], [-2.6, 3.9, 0.8], 50),
  walk(17.5, [-2.6, 5.3, 2.2], [-2.2, 3.7, -0.3], 52),
  walk(18.8, [-3.3, 5, -0.2], [-1.2, 3.3, -0.3], 54),
  walk(20.6, [-1.8, 4.2, -0.3], [0.4, 2, -0.3], 56),
  walk(21.8, [-0.6, 2.95, -0.3], [2.2, 1.6, -0.3], 58),
  walk(22.5, [-0.3, 2.65, 0.1], [2.3, 1.5, -0.9], 59), // holds the camera back from the kitchen island: the spline between 21.8 and 23.2 swung out to 0.5 m from it
  walk(23.2, [0, 2.7, -0.3], [2.5, 1.4, -2], 60),
  walk(23.21, [0, 2.7, -0.3], [2.5, 1.4, -2], 60), // the same again: the way out starts from here, so the spline into 23.2 comes to rest instead of leaning towards the outside view and swinging out at the kitchen island
  [25.4, 0.4, 0.55, 1.25, [0.79, 0, -1.52], 0, 35, 'smooth'],
  [28.2, 1, 0.85, 1.15, HERO, 0, 35, 'smooth'],
  [30.5, -0.35, 1.4, 1.25, HERO, 0, 35, 'smooth'],
].map(([t, az, pol, dist, at, roll, fov, ease, inside = 0]) => ({ t, az, pol, dist, at, roll, fov, ease, inside }))

// `inside` (0 to 1, the last number of a key; walk() keys are 1): how much of the
// camera's way is inside the house. The camera stands further back on a narrow
// screen to fit the whole house, but inside it must keep its real distance, or on
// a phone it ends up above the house.
export const INSIDE_SCALE = REF // metres of camera distance per unit of `dist`, inside

export const END = KEYS[KEYS.length - 1].t
const FOCUS = [
  [1.5, 'floor-upper'],
  [4.2, 'floor-ground'],
  [9.4, 'outside'],
  [21.8, 'floor-ground'], // when the camera has come down the stairs (walk key 21.8), not while it is still on them
  [28.4, 'outside'],
]

export function focusAt(time) {
  let id = 'outside'
  for (const [from, focus] of FOCUS) if (time >= from) id = focus
  return id
}

export const CUT_SPREAD = 1
export const DOORS = { open: [13, 14.6], close: [28.4, 30.4] }
export const TITLE_SHOWN = [[0, 1.4], [30.6, 99]]
export const SLIDE_SECONDS = 2.2
export const BACKDROP_SHIFT = 0.08

const pose = { az: 0, pol: 0, dist: 0, at: [0, 0, 0], roll: 0, fov: 35, inside: 0 }
const mix = (a, b, f) => a + (b - a) * f

const cardinal = (p0, p1, p2, p3, f) =>
  0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)

const SCALARS = ['az', 'pol', 'dist', 'roll', 'fov', 'inside']

export function poseAt(time) {
  const t = Math.min(Math.max(time, 0), END)
  let i = KEYS.length - 2
  while (i > 0 && KEYS[i].t > t) i--
  const a = KEYS[i]
  const b = KEYS[i + 1]
  const f = EASE[b.ease]((t - a.t) / (b.t - a.t))
  if (b.ease === 'spline') {
    const before = KEYS[Math.max(i - 1, 0)]
    const after = KEYS[Math.min(i + 2, KEYS.length - 1)]
    for (const k of SCALARS) pose[k] = cardinal(before[k], a[k], b[k], after[k], f)
    for (let k = 0; k < 3; k++) pose.at[k] = cardinal(before.at[k], a.at[k], b.at[k], after.at[k], f)
    if (t > 17.4 && t < 23.4) {
      pose.at[1] += 0.03 * Math.sin(t * 8)
      pose.roll += 0.006 * Math.sin(t * 4)
    }
    return pose
  }
  for (const k of SCALARS) pose[k] = mix(a[k], b[k], f)
  for (let k = 0; k < 3; k++) pose.at[k] = mix(a.at[k], b.at[k], f)
  return pose
}

export function orbitAt(clock) {
  const p = poseAt(0)
  p.az = -0.35 + Math.sin(clock * 0.15) * 0.6
  return p
}

export const smoothstep = smooth
