// Hand gestures → camera + selection, next to the mouse: it drives the same
// <CameraControls> (made default in CameraRig) instead of replacing it.
//   pointing          hover outline on the part under the hand cursor
//   pinch + drag      orbit
//   pinch tap         select that part
// One hand only for now; zoom stays on scroll / trackpad pinch.
//
// Only selectable surfaces carry `userData.surfaceId` (see Surface.jsx), so a
// part that can't be picked this turn is skipped, like the mouse skips it.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HANDS } from '../hands/config'
import { handHover, handInput, onHandEvent } from '../hands/handTracker'

const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()

export function HandControls({ onSelect }) {
  const three = useThree()
  const { gl } = three
  const start = useRef({ id: -1, kind: 'none', onRoom: false, azimuth: 0, polar: 0, smoothTime: undefined })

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

  useFrame(({ controls }) => {
    const g = handInput.gesture
    // Inert room (waiting screen, interlude): the hand can't touch it, like the mouse.
    const usable = !gl.domElement.closest('[inert]')
    const pointing = usable && handInput.present && g.kind !== 'drag'
    handHover.set(pointing && onSelect ? surfaceAt(handInput.cursor.x, handInput.cursor.y, three) : null)

    if (!controls) return
    const s = start.current

    // Remember where the camera was when this gesture (or phase of it) began.
    if (g.id !== s.id || g.kind !== s.kind) {
      // A pinch only grabs the room when it starts on the room (not on the panel).
      const onRoom = g.id === s.id ? s.onRoom : document.elementFromPoint(g.start.x, g.start.y) === gl.domElement
      // Snappy camera while the hand drives it; the normal glide otherwise.
      const handDriven = g.kind === 'drag' && onRoom
      if (handDriven && s.smoothTime === undefined) {
        s.smoothTime = controls.smoothTime
        controls.smoothTime = HANDS.cameraSmoothTime
      } else if (!handDriven && s.smoothTime !== undefined) {
        controls.smoothTime = s.smoothTime
        s.smoothTime = undefined
      }
      Object.assign(s, { id: g.id, kind: g.kind, onRoom, azimuth: controls.azimuthAngle, polar: controls.polarAngle })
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
  for (const hit of raycaster.intersectObjects(scene.children, true)) {
    const id = hit.object.userData.surfaceId
    if (id) return id
  }
  return null
}
