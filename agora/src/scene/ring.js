// The ring under the house: its points and colours, and where they are on the
// screen (ringProjector, for the start's particles). ParticleRing.jsx draws it.

import * as THREE from 'three'
import { FOOTPRINT } from '../config/room'

export const FADE_S = 0.9 // how long the ring takes to fade in
const Y = -0.03 // the house stands straight on it: just under its floor (RoomScene.jsx)
export const TURN = 0.02 // radians a second
const WHITE = new THREE.Color('#ffffff')
const BLUE = new THREE.Color('#9ec5ff')

const TAU = Math.PI * 2

// Every point: where it is [x, y, z] round the centre, and its colour.
function buildRing() {
  const R = (Math.max(FOOTPRINT.width, FOOTPRINT.depth) / 2) * 1.25
  const points = []
  const add = (radius, angle, lift = 0, blue = Math.random() < 0.3) => points.push({ radius, angle, lift, blue })
  // thin rings, all the way round
  for (const [f, density] of [[0.46, 14], [0.6, 10], [0.84, 10], [0.97, 22], [1.03, 16]]) {
    const n = Math.round(TAU * R * f * density)
    for (let i = 0; i < n; i++) add(R * f + (Math.random() - 0.5) * 0.04, (i / n) * TAU + Math.random() * 0.002)
  }
  // the thick band between them, textured: denser in patches
  for (let i = 0; i < 9000; i++) {
    const angle = Math.random() * TAU
    const f = 0.62 + Math.random() * 0.33
    if (Math.random() > 0.45 + 0.55 * Math.sin(angle * 9 + f * 14) ** 2) continue
    add(R * f, angle)
  }
  // spokes
  for (let s = 0; s < 24; s++) {
    const angle = (s / 24) * TAU
    for (let i = 0; i < 70; i++) add(R * (0.46 + (0.51 * i) / 70), angle + (Math.random() - 0.5) * 0.004)
  }
  // ticks on the edge
  for (let s = 0; s < 180; s++) {
    const angle = (s / 180) * TAU
    const long = s % 5 === 0
    for (let i = 0; i < (long ? 8 : 4); i++) add(R * (1.03 + (i / 8) * (long ? 0.07 : 0.035)), angle, 0, false)
  }

  const count = points.length
  // shuffled, so every stretch of them is spread over the whole ring (ringProjector)
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[points[i], points[j]] = [points[j], points[i]]
  }
  const settled = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  points.forEach((p, i) => {
    settled.set([Math.cos(p.angle) * p.radius, Y + p.lift, Math.sin(p.angle) * p.radius], i * 3)
    const color = p.blue ? BLUE : WHITE
    const dim = 0.55 + Math.random() * 0.45
    colors.set([color.r * dim, color.g * dim, color.b * dim], i * 3)
  })
  return { count, settled, colors }
}


// One ring for the page (there's one scene), like the scenery's plaster.
const ring = buildRing()
export const geometry = new THREE.BufferGeometry()
geometry.setAttribute('position', new THREE.BufferAttribute(ring.settled, 3))
geometry.setAttribute('color', new THREE.BufferAttribute(ring.colors, 3))

// The scene's camera and the ring's group, for ringProjector.
export const view = { camera: null, canvas: null, group: null }
const point = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

// Where the ring's points are on the screen now: (i, n) → [x, y] in CSS px,
// the i-th of n points spread over the ring; null while there's no scene.
// Only the half in front of the house: on the screen the far half lies over
// the house, and the 3D ring hides it there behind the house anyway.
const near = new Uint32Array(ring.count)
const toCamera = new THREE.Vector3()
export const ringProjector = () => projector()

function projector() {
  const { camera, canvas, group } = view
  if (!camera || !group) return null
  group.updateMatrixWorld()
  toCamera.copy(camera.position).sub(group.position).setY(0).applyAxisAngle(UP, -group.rotation.y).normalize()
  let count = 0
  for (let k = 0; k < ring.count; k++) {
    const x = ring.settled[k * 3]
    const z = ring.settled[k * 3 + 2]
    if ((x * toCamera.x + z * toCamera.z) / Math.hypot(x, z) > 0.1) near[count++] = k
  }
  const rect = canvas.getBoundingClientRect()
  return (i, n) => {
    const k = near[Math.floor((i * count) / n) % count]
    point.fromArray(ring.settled, k * 3).applyMatrix4(group.matrixWorld).project(camera)
    return [rect.left + ((point.x + 1) / 2) * rect.width, rect.top + ((1 - point.y) / 2) * rect.height]
  }
}

// --- the platform, drawn by the start's particles ---------------------------
//
// While the particles build the platform (ui/HandIntro.jsx) they're drawn
// as clean concentric rings, one evenly spaced circle after the other from the
// middle out, the way the 3D ring's own thin rings run. The house isn't there
// yet, so every ring shows whole. ringBuilder(): (i, n) → [x, y] CSS px for
// particle i of n, null while there's no scene; .rings how many rings,
// .ringOf(i) which one it's on (0 = the innermost).
const BUILD = [0.46, 0.54, 0.62, 0.7, 0.78, 0.86, 0.95, 1.03, 1.09]
const BUILD_R = (Math.max(FOOTPRINT.width, FOOTPRINT.depth) / 2) * 1.25
const plans = new Map() // n → where each of n particles goes on its ring

function planOf(n) {
  if (!plans.has(n)) {
    const total = BUILD.reduce((sum, f) => sum + f, 0)
    const at = []
    const ringOf = new Uint8Array(n)
    let i = 0
    BUILD.forEach((f, k) => {
      const share = k === BUILD.length - 1 ? n - i : Math.round((n * f) / total)
      for (let j = 0; j < share && i < n; j++, i++) {
        // evenly round the ring, every other ring half a step on
        at[i] = [BUILD_R * f, ((j + (k % 2) / 2) / share) * TAU]
        ringOf[i] = k
      }
    })
    plans.set(n, { at, ringOf })
  }
  return plans.get(n)
}

export function ringBuilder() {
  const { camera, canvas, group } = view
  if (!camera || !group) return null
  group.updateMatrixWorld()
  const rect = canvas.getBoundingClientRect()
  const project = (i, n) => {
    const [radius, angle] = planOf(n).at[i]
    point.set(Math.cos(angle) * radius, Y, Math.sin(angle) * radius).applyMatrix4(group.matrixWorld).project(camera)
    return [rect.left + ((point.x + 1) / 2) * rect.width, rect.top + ((1 - point.y) / 2) * rect.height]
  }
  project.rings = BUILD.length
  project.ringOf = (i, n) => planOf(n).ringOf[i]
  return project
}
