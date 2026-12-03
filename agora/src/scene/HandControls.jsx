// Hand gestures → camera + selection, next to the mouse: it drives the same
// <CameraControls> (made default in CameraRig) instead of replacing it.
//   pointing          hover outline on the part under the hand cursor
//   pinch + drag      orbit
//   fist + move       pan: the house follows the hand, as if grabbed
//   pinch tap         select that part
// One hand only for now; zoom stays on scroll / trackpad pinch.
//
// Only selectable surfaces carry `userData.surfaceId` (see Surface.jsx): a
// part that can't be picked this turn is in the way but picks nothing.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HANDS } from '../hands/config'
import { handHover, handInput, onHandEvent } from '../hands/handTracker'
import { OUTSIDE } from '../config/room'

const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
const target = new THREE.Vector3()
// How far the point the camera looks at may be panned past the house (metres).
const PAN_MARGIN = 3
const PAN_BOUNDS = new THREE.Box3(
  new THREE.Vector3(OUTSIDE.x[0] - PAN_MARGIN, 0, OUTSIDE.z[0] - PAN_MARGIN),
  new THREE.Vector3(OUTSIDE.x[1] + PAN_MARGIN, OUTSIDE.eyeY + 8, OUTSIDE.z[1] + PAN_MARGIN),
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
    smoothTime: undefined,
  })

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

  useFrame(({ controls, camera }) => {
    const g = handInput.gesture
    // Inert room (waiting screen, interlude): the hand can't touch it, like the mouse.
    const usable = !gl.domElement.closest('[inert]')
    const pointing = usable && handInput.present && g.kind !== 'drag' && g.kind !== 'grab'
    handHover.set(pointing && onSelect ? surfaceAt(handInput.cursor.x, handInput.cursor.y, three) : null)

    if (!controls) return
    const s = start.current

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
        .clamp(PAN_BOUNDS.min, PAN_BOUNDS.max)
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
