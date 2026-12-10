// Hand gestures → camera + selection, next to the mouse: it drives the same
// <CameraControls> (made default in CameraRig) instead of replacing it.
//   pointing          hover outline on the part under the hand cursor
//   pinch + drag      orbit
//   fist + move       pan: the house follows the hand, as if grabbed
//   tap               select that part (a pinch, or a pinch or fist held still)
//   hand size         zoom: hand nearer to the webcam = camera nearer to the house
// All with one hand.
//
// Zoom is absolute (see hands/config.js → zoom): at the home hand size the
// camera stands where CameraRig framed it (scene/framing.js); nearer or further
// zooms from there, in towards the hand cursor and back out the way it came. While a hand is in view it sets the distance, so the
// mouse wheel only zooms with no hand in view. When the hand leaves, the
// camera stays where it was.
//
// Only selectable surfaces carry `userData.surfaceId` (see Surface.jsx): a
// part that can't be picked this turn is in the way but picks nothing.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HANDS } from '../hands/config'
import { handHover, handInput, onHandEvent } from '../hands/handTracker'
import { BOUNDS, MAX_DISTANCE, MIN_DISTANCE, framing } from './framing'

const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
const target = new THREE.Vector3()
const now = new THREE.Vector3()
const shift = new THREE.Vector3()

export function HandControls({ onSelect }) {
  const three = useThree()
  const { gl } = three
  const start = useRef({
    id: -1,
    kind: 'none',
    onRoom: false,
    azimuth: 0,
    polar: 0,
    target: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    smoothTime: undefined,
  })
  // moving: really zooming (not just the hand's wobble). shift: how far zooming
  // in to the cursor has moved the view from where CameraRig put it.
  const zoom = useRef({ active: false, distance: 0, moving: false, shift: new THREE.Vector3(), framed: 0 })

  useEffect(
    () =>
      onHandEvent((type, detail) => {
        if (type !== 'tap') return
        const id = onSelect && surfaceAt(detail.x, detail.y, three)
        if (id) onSelect(id)
      }),
    [onSelect, three],
  )

  useEffect(() => () => handHover.set(null), [])

  useFrame(({ controls, camera }, delta) => {
    const g = handInput.gesture
    // Inert room (waiting screen, interlude): the hand can't touch it, like the mouse.
    const usable = !gl.domElement.closest('[inert]')
    const pointing = usable && handInput.present && g.kind !== 'drag' && g.kind !== 'grab'
    handHover.set(pointing && onSelect ? surfaceAt(handInput.cursor.x, handInput.cursor.y, three) : null)

    if (!controls) return
    const s = start.current

    // Zoom. Eased here (not by the controls) so it keeps its own pace while a
    // drag makes the controls snappy, and glides along when CameraRig frames
    // another room. Starts from wherever the camera is, so nothing jumps
    // when the hand comes in.
    const z = zoom.current
    if (z.framed !== framing.n) {
      z.framed = framing.n
      z.shift.set(0, 0, 0)
    }
    if (usable && handInput.present && handInput.size > 0 && framing.distance) {
      if (!z.active) z.distance = controls.distance
      z.active = true
      const wanted = distanceForSize(handInput.size, framing.distance)
      const off = Math.abs(wanted / z.distance - 1)
      z.moving = off > (z.moving ? HANDS.zoom.stop : HANDS.zoom.start)
      if (z.moving) {
        const before = z.distance
        z.distance += (wanted - z.distance) * (1 - Math.exp(-delta / HANDS.zoom.smoothTime))
        if (pointing) zoomToCursor(z, before, three, controls)
      }
      controls.dollyTo(z.distance, false)
    } else {
      z.active = false
    }

    // Remember where the camera was when this gesture (or phase of it) began.
    if (g.id !== s.id || g.kind !== s.kind) {
      // A pinch only grabs the room when it starts on the room (not on the panel).
      const onRoom = g.id === s.id ? s.onRoom : document.elementFromPoint(g.start.x, g.start.y) === gl.domElement
      // Snappy camera while the hand drives it; the normal glide otherwise.
      const handDriven = (g.kind === 'drag' || g.kind === 'grab') && onRoom
      if (handDriven && s.smoothTime === undefined) {
        s.smoothTime = controls.smoothTime
        controls.smoothTime = HANDS.cameraSmoothTime
      } else if (!handDriven && s.smoothTime !== undefined) {
        controls.smoothTime = s.smoothTime
        s.smoothTime = undefined
      }
      Object.assign(s, { id: g.id, kind: g.kind, onRoom, azimuth: controls.azimuthAngle, polar: controls.polarAngle })
      controls.getTarget(s.target)
      s.right.setFromMatrixColumn(camera.matrixWorld, 0)
      s.up.setFromMatrixColumn(camera.matrixWorld, 1)
    }

    // Pan: the house moves with the hand, so the camera moves the other way.
    // Metres per pixel at the distance the camera looks at.
    if (g.kind === 'grab' && s.onRoom && usable) {
      const { x, y } = handInput.cursor
      const k = (2 * controls.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / window.innerHeight
      target
        .copy(s.target)
        .addScaledVector(s.right, -(x - g.start.x) * k * HANDS.panSpeed)
        .addScaledVector(s.up, (y - g.start.y) * k * HANDS.panSpeed)
        .clamp(BOUNDS.min, BOUNDS.max)
      controls.moveTo(target.x, target.y, target.z, true)
    }

    if (g.kind === 'drag' && s.onRoom && usable) {
      const { x, y } = handInput.cursor
      const k = HANDS.orbitSpeed / window.innerHeight
      controls.rotateTo(s.azimuth - (x - g.start.x) * k, s.polar - (y - g.start.y) * k, true)
    }
  })

  return null
}

// The zoom went from `before` to z.distance: move the view along, so what's under
// the hand cursor stays there. Zooming out takes the same way back, so at the
// home hand size you're where CameraRig put you (plus what you panned yourself).
function zoomToCursor(z, before, { camera, gl }, controls) {
  controls.getTarget(target)
  controls.getTarget(now, false)
  if (target.distanceToSquared(now) > 1e-4) return // still gliding somewhere: leave it
  const home = framing.distance * HANDS.zoom.homeDistance
  const from = Math.min(before, home)
  const to = Math.min(z.distance, home)
  const { x, y } = handInput.cursor

  if (to < from) {
    if (document.elementFromPoint(x, y) !== gl.domElement) return // on a button: straight in
    // the cursor, on the plane the camera looks at
    const rect = gl.domElement.getBoundingClientRect()
    const height = from * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
    const right = (((x - rect.left) / rect.width) * 2 - 1) * height * camera.aspect
    const up = -(((y - rect.top) / rect.height) * 2 - 1) * height
    shift.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(right)
    shift.addScaledVector(now.setFromMatrixColumn(camera.matrixWorld, 1), up)
    shift.multiplyScalar(1 - to / from)
  } else if (from < home) shift.copy(z.shift).multiplyScalar((home - to) / (home - from) - 1)
  else return

  now.copy(target)
  target.add(shift).clamp(BOUNDS.min, BOUNDS.max)
  z.shift.add(target).sub(now)
  controls.moveTo(target.x, target.y, target.z, false)
}

// Hand size → camera distance, from the distance CameraRig framed. Apparent
// size is 1 / distance to the webcam, so this works in ratios: hand 2× nearer
// = house 2^gain × nearer (minus the dead zone around home).
function distanceForSize(size, framed) {
  const { homeSize, homeDistance, gain, deadZone } = HANDS.zoom
  const l = Math.log(size / homeSize)
  const past = Math.sign(l) * Math.max(0, Math.abs(l) - Math.log(1 + deadZone))
  return THREE.MathUtils.clamp(framed * homeDistance * Math.exp(-past * gain), MIN_DISTANCE, MAX_DISTANCE)
}

// The selectable part under viewport point (x, y), or null.
function surfaceAt(x, y, { camera, scene, gl }) {
  if (document.elementFromPoint(x, y) !== gl.domElement) return null
  const rect = gl.domElement.getBoundingClientRect()
  ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  // Only the first thing the hand points at: a part that can't be picked is
  // in the way, like for the mouse (Surface.jsx).
  const [hit] = raycaster.intersectObjects(scene.children, true)
  return hit?.object.userData.surfaceId ?? null
}
