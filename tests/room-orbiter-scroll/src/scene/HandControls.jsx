// Hand gestures → camera + selection, next to the mouse: it drives the same
// <CameraControls> (made default in CameraRig) instead of replacing it.
// All with one hand:
//   pinch tap         select the surface under the hand cursor
//   pinch + drag      orbit
//   fist + move       pan: the room follows the hand, as if grabbed
//   hand size         zoom: hand nearer to the webcam = camera nearer to the room
//
// Zoom is absolute (see hands/config.js → zoom): while a hand is in view it
// sets the distance, so the mouse wheel only works with no hand in view. When
// the hand leaves, the camera stays where it was.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HANDS } from '../hands/config'
import { handInput, onHandEvent } from '../hands/handTracker'
import { ROOM } from '../config/room'
import { HOME_DISTANCE, MAX_DISTANCE, MIN_DISTANCE } from './camera'

const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
const target = new THREE.Vector3()
// How far the point the camera looks at may be panned past the room (metres).
const PAN_MARGIN = 3
const PAN_BOUNDS = new THREE.Box3(
  new THREE.Vector3(-ROOM.width / 2 - PAN_MARGIN, 0, -ROOM.depth / 2 - PAN_MARGIN),
  new THREE.Vector3(ROOM.width / 2 + PAN_MARGIN, ROOM.height + 4, ROOM.depth / 2 + PAN_MARGIN),
)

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
    smoothTime: undefined, // the controls' own easing, while a hand gesture overrides it
  })
  const zoom = useRef({ distance: HOME_DISTANCE })

  useEffect(
    () =>
      onHandEvent((type, detail) => {
        if (type !== 'tap') return
        const id = surfaceAt(detail.x, detail.y, three)
        if (id) onSelect(id)
      }),
    [onSelect, three],
  )

  useFrame(({ controls, camera }, delta) => {
    if (!controls) return
    const g = handInput.gesture
    const s = start.current

    // Remember where the camera was when this gesture (or phase of it) began.
    if (g.id !== s.id || g.kind !== s.kind) {
      // A pinch only grabs the room when it starts on the room (not on the panel).
      const onRoom = g.id === s.id ? s.onRoom : document.elementFromPoint(g.start.x, g.start.y) === gl.domElement
      Object.assign(s, { id: g.id, kind: g.kind, onRoom, azimuth: controls.azimuthAngle, polar: controls.polarAngle })
      controls.getTarget(s.target)
      s.right.setFromMatrixColumn(camera.matrixWorld, 0)
      s.up.setFromMatrixColumn(camera.matrixWorld, 1)
    }

    // Zoom. Eased here (not by the controls) so it keeps its own pace while
    // a drag makes the controls snappy. Starts from wherever the camera is,
    // so a mouse-wheel zoom from before the hand came in doesn't jump.
    const z = zoom.current
    if (handInput.present && handInput.size > 0) {
      if (!z.active) z.distance = controls.distance
      z.active = true
      const wanted = distanceForSize(handInput.size)
      z.distance += (wanted - z.distance) * (1 - Math.exp(-delta / HANDS.zoom.smoothTime))
      controls.dollyTo(z.distance, false)
    } else {
      z.active = false
    }

    // Snappy camera while the hand drives it; the normal glide otherwise.
    const handDriven = (g.kind === 'drag' || g.kind === 'grab') && s.onRoom
    if (handDriven && s.smoothTime === undefined) {
      s.smoothTime = controls.smoothTime
      controls.smoothTime = HANDS.cameraSmoothTime
    } else if (!handDriven && s.smoothTime !== undefined) {
      controls.smoothTime = s.smoothTime
      s.smoothTime = undefined
    }

    // Pan: the room moves with the hand, so the camera moves the other way.
    // Metres per pixel at the distance the camera looks at.
    if (g.kind === 'grab' && s.onRoom) {
      const { x, y } = handInput.cursor
      const k = (2 * controls.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / window.innerHeight
      target
        .copy(s.target)
        .addScaledVector(s.right, -(x - g.start.x) * k * HANDS.panSpeed)
        .addScaledVector(s.up, (y - g.start.y) * k * HANDS.panSpeed)
        .clamp(PAN_BOUNDS.min, PAN_BOUNDS.max)
      controls.moveTo(target.x, target.y, target.z, true)
    }

    if (g.kind === 'drag' && s.onRoom) {
      const { x, y } = handInput.cursor
      const k = HANDS.orbitSpeed / window.innerHeight
      controls.rotateTo(s.azimuth - (x - g.start.x) * k, s.polar - (y - g.start.y) * k, true)
    }
  })

  return null
}

// Hand size → camera distance. At homeSize: the start view. Apparent size is
// 1 / distance to the webcam, so this works in ratios: hand 2× nearer =
// room 2^gain × nearer (minus the dead zone around home).
function distanceForSize(size) {
  const { homeSize, gain, deadZone } = HANDS.zoom
  const l = Math.log(size / homeSize)
  const past = Math.sign(l) * Math.max(0, Math.abs(l) - Math.log(1 + deadZone))
  return THREE.MathUtils.clamp(HOME_DISTANCE * Math.exp(-past * gain), MIN_DISTANCE, MAX_DISTANCE)
}

// The surface under viewport point (x, y), or null.
function surfaceAt(x, y, { camera, scene, gl }) {
  if (document.elementFromPoint(x, y) !== gl.domElement) return null
  const rect = gl.domElement.getBoundingClientRect()
  ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  const hit = raycaster.intersectObjects(scene.children, true).find((h) => h.object.isMesh)
  return hit ? findSurfaceId(hit.object) : null
}

function findSurfaceId(object) {
  for (let o = object; o; o = o.parent) if (o.userData.surfaceId) return o.userData.surfaceId
  return null
}
