// How walls (and whole storeys) go down and come back up, shared by Surface.jsx
// and Scenery.jsx so everything that folds moves the same way.
//
// A fold is a number: 1 = standing, CUT_HEIGHT = cut away, HIDDEN = gone. It
// follows its target like a critically damped spring (SmoothDamp): it starts
// and ends softly, and when the target changes half way (the camera turns past
// a wall, another floor is picked) it keeps its speed and turns round, instead
// of stopping dead and starting over.
//
// The fold doesn't squash anything: the pieces slide down, and a clipping
// plane at the foot of the storey cuts off what has gone below the floor, so
// textures, windows and doors keep their size. See `makeClip`.

import * as THREE from 'three'
import { createPlasterMaterial } from './plasterMaterial'

export const CUT_HEIGHT = 0.12 // fraction of wall height left when cut away
export const HIDDEN = 0.02 // …and when a storey is hidden
const SINK = 0.1 // metres: a hidden piece sinks this far below the floor line, so no edge is left

const SMOOTH_NORMAL = 0.24 // seconds, roughly a third of the time it takes to settle
const SMOOTH_SPREAD = 0.34 // the hallway's slower, staggered cutaway
const MAX_STEP = 0.05 // a hitch (shadow redraw, shader compile) must not make a wall jump

export const makeFold = (value = 1) => ({ value, speed: 0, target: value, left: 0 })

// Moves `fold` on by `delta`. `delay`: how long to wait before starting, when
// it is standing still and the target changes (the walls go one after the other
// in the hallway); a fold already moving turns round at once.
// Returns true while it moves.
export function stepFold(fold, target, delay, delta, spread) {
  if (target !== fold.target) {
    fold.target = target
    fold.left = Math.abs(fold.speed) > 1e-3 ? 0 : delay
  }
  const dt = Math.min(delta, MAX_STEP)
  if (fold.left > 0) {
    fold.left -= dt
    return false
  }
  const change = fold.value - fold.target
  if (change === 0 && fold.speed === 0) return false
  const omega = 2 / (spread ? SMOOTH_SPREAD : SMOOTH_NORMAL)
  const x = omega * dt
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const temp = (fold.speed + omega * change) * dt
  fold.speed = (fold.speed - omega * temp) * decay
  fold.value = Math.min(1, Math.max(0, fold.target + (change + temp) * decay))
  if (Math.abs(fold.value - fold.target) < 1e-4 && Math.abs(fold.speed) < 1e-3) {
    fold.value = fold.target
    fold.speed = 0
  }
  return true
}

// How far down a piece that is `travel` tall (from the floor line up) has slid:
// all of it, and a little more, once it is hidden.
export const dropOf = (fold, travel) =>
  (1 - fold.value) * travel + SINK * Math.min(1, Math.max(0, (CUT_HEIGHT - fold.value) / (CUT_HEIGHT - HIDDEN)))

// Hidden, or still waiting down there for its turn to come back: not drawn at all.
export const isGone = (fold) => fold.value <= HIDDEN + 1e-3

// A clipping plane that cuts away everything below `floorY` (needs
// renderer.localClippingEnabled). Nothing at rest reaches below the lowest
// point of what it is made for, so only what has slid down is cut.
// A few millimetres below the floor line, so the foot of a standing wall, exactly on it, is never nibbled away.
export const makeClip = (floorY) => [new THREE.Plane(new THREE.Vector3(0, 1, 0), -(floorY - 0.003))]
export const CLIPPED = { clipShadows: true }

// White plaster that is cut by the same plane (scenery that slides with a wall).
const plasters = new WeakMap()
export function clippedPlaster(clip) {
  if (!plasters.has(clip)) plasters.set(clip, createPlasterMaterial({ ...CLIPPED, clippingPlanes: clip }))
  return plasters.get(clip)
}
