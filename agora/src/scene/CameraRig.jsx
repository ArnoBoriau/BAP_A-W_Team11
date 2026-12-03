// Orbit camera. When the focus changes, it glides to the storey the surface is
// on, facing the selected wall (or looking down onto the floor). No focus:
// back to an overview of the whole house. A view the player chose with the
// floor buttons (config/room.js VIEWS) goes before the focus: the camera
// glides to that storey (or the whole house) and keeps the angle it has.

import { useEffect, useRef } from 'react'
import { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { AREAS_BY_ID, OUTSIDE, OUTSIDE_ID, VIEWS_BY_ID } from '../config/room'

const WALL_POLAR = 1.05 // radians from straight up
const FLOOR_POLAR = 0.5
// How far to stand back from a room: bigger rooms need more distance.
const roomDistance = (room) => 5 + 1.4 * Math.max(room.x[1] - room.x[0], room.z[1] - room.z[0])
const OVERVIEW_DISTANCE = roomDistance(OUTSIDE) // the whole house
// The distances above suit a wide screen; a narrower window (e.g. two side by
// side) sees less across, so the camera stands further back.
const WIDE_ASPECT = 1.5

// view: { id, n } (n: pressed again, so the same view glides back too) or null
export function CameraRig({ surfaces, selectedId, view }) {
  const controls = useRef()
  const aim = view ? `view:${view.id}:${view.n}` : selectedId
  const previousAim = useRef(aim)
  const { size } = useThree()
  const fit = Math.max(1, WIDE_ASPECT / (size.width / size.height))

  useEffect(() => {
    controls.current?.setTarget(0, OUTSIDE.eyeY, 0, false)
  }, [])

  useEffect(() => {
    const c = controls.current
    if (!c || previousAim.current === aim) return
    previousAim.current = aim

    if (view) {
      const v = VIEWS_BY_ID[view.id]
      c.moveTo((v.x[0] + v.x[1]) / 2, v.eyeY, (v.z[0] + v.z[1]) / 2, true)
      c.dollyTo((view.id === OUTSIDE_ID ? OVERVIEW_DISTANCE : roomDistance(v) * 0.8) * fit, true)
      return
    }

    const surface = surfaces.find((s) => s.id === selectedId)
    if (!surface) {
      c.moveTo(0, OUTSIDE.eyeY, 0, true)
      c.dollyTo(OVERVIEW_DISTANCE * fit, true)
      return
    }

    const room = AREAS_BY_ID[surface.roomId]
    c.moveTo((room.x[0] + room.x[1]) / 2, room.eyeY, (room.z[0] + room.z[1]) / 2, true)
    c.dollyTo(roomDistance(room) * fit, true)
    if (surface.kind === 'floor') {
      c.rotatePolarTo(FLOOR_POLAR, true)
    } else if (surface.rotationY != null) {
      // Take the shortest way round instead of unwinding accumulated turns.
      const delta =
        THREE.MathUtils.euclideanModulo(surface.rotationY - c.azimuthAngle + Math.PI, Math.PI * 2) - Math.PI
      c.rotateTo(c.azimuthAngle + delta, WALL_POLAR, true)
    }
  }, [aim, view, selectedId, surfaces, fit])

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={4}
      maxDistance={48}
      minPolarAngle={0.15}
      maxPolarAngle={1.42}
      smoothTime={0.35}
    />
  )
}
