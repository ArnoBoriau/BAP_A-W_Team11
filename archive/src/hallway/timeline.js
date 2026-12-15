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
  return [t, Math.atan2(dx, dz), Math.acos(dy / length), length / REF, at, 0, fov, 'spline']
}

const KEYS = [
  [0, -0.35, 1.4, 1.25, HERO, 0, 35, 'smooth'],
  [5, 0, 1.4, 1.1, HERO, 0, 35, 'smooth'],
  [7.3, 1.15, 1.5, 0.55, [0.8, 2.2, -1.5], 0.14, 40, 'spline'],
  [8.8, 0.75, 1.5, 0.5, [0.2, 2.3, 0.5], 0, 42, 'spline'],
  [10, 0.35, 1.52, 0.4, [-0.5, 2.4, 2.5], -0.12, 44, 'spline'],
  [12.2, -0.25, 1.5, 0.34, [2, 2.2, 3], 0.1, 44, 'spline'],
  [14.2, 0.05, 1.5, 0.2, [-1.5, 3.6, 6], -0.06, 38, 'spline'],
  walk(15.8, [-2.5, 5.4, 10.2], [-2.5, 4.6, 6.5], 34),
  walk(16.8, [-2.5, 5.3, 8.6], [-2.5, 4.4, 4.8], 36),
  walk(17.6, [-2.5, 4.9, 6.9], [-2.5, 4.2, 3.5], 34),
  walk(18.5, [-2.55, 4.5, 4.9], [-2.6, 4.2, 2], 36),
  walk(19.5, [-2.6, 4.4, 2.6], [-2.6, 4.1, -0.2], 38),
  walk(20.8, [-3.4, 4.5, -0.3], [-1.2, 3.6, -0.3], 42),
  walk(22.6, [-1.4, 3.3, -0.3], [0.8, 1.4, -0.3], 46),
  walk(23.8, [0.2, 2, -0.3], [2.6, 1.5, -0.3], 46),
  walk(25.2, [1.3, 1.9, -0.6], [1, 1.6, -3.8], 44),
  [27.4, 0.4, 0.55, 1.25, [0.79, 0, -1.52], 0, 35, 'smooth'],
  [30.2, 1, 0.85, 1.15, HERO, 0, 35, 'smooth'],
  [32.5, -0.35, 1.4, 1.25, HERO, 0, 35, 'smooth'],
].map(([t, az, pol, dist, at, roll, fov, ease]) => ({ t, az, pol, dist, at, roll, fov, ease }))

export const END = KEYS[KEYS.length - 1].t
const FOCUS = [
  [8, 'floor-upper'],
  [10.8, 'floor-ground'],
  [13.6, 'outside'],
  [25.4, 'floor-ground'],
  [30.4, 'outside'],
]

export function focusAt(time) {
  let id = 'outside'
  for (const [from, focus] of FOCUS) if (time >= from) id = focus
  return id
}

export const CUT_SPREAD = 2.2
export const DOORS = { open: [15, 16.6], close: [30.4, 32.4] }
export const TITLE_SHOWN = [[0, 5.2], [32.6, 99]]
export const SLIDE_SECONDS = 2.2
export const BACKDROP_SHIFT = 0.08

const pose = { az: 0, pol: 0, dist: 0, at: [0, 0, 0], roll: 0, fov: 35 }
const mix = (a, b, f) => a + (b - a) * f

const cardinal = (p0, p1, p2, p3, f) =>
  0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)

const SCALARS = ['az', 'pol', 'dist', 'roll', 'fov']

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
    if (t > 19.4 && t < 25.4) {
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
