// Orbit camera. When the focus changes, it glides to the storey the surface is
// on, facing the selected wall (or looking down onto the floor). No focus:
// back to an overview of the whole house. A view the player chose with the
// floor buttons (config/room.js VIEWS) goes before the focus: the camera
// glides to that storey (or the whole house) and keeps the angle it has.
// The mouse wheel and the trackpad zoom to the cursor (the hand: HandControls).

import { useEffect, useRef } from 'react'
import { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { AREAS_BY_ID, OUTSIDE, OUTSIDE_ID, VIEWS_BY_ID } from '../config/room'
import { SETTLE_MS } from '../ui/useSettle'
import { BOUNDS, MAX_DISTANCE, MIN_DISTANCE, framing } from './framing'
import { revealRoom } from './revealRoom'

const WALL_POLAR = 1.05 // radians from straight up
const FLOOR_POLAR = 0.5
const START = { azimuth: 0.2, polar: 1.38, zoom: 0.85 }
// How far to stand back from a room: bigger rooms need more distance.
const roomDistance = (room) => 5 + 1.4 * Math.max(room.x[1] - room.x[0], room.z[1] - room.z[0])
const OVERVIEW_DISTANCE = roomDistance(OUTSIDE) // the whole house
const HOME_DISTANCE = OVERVIEW_DISTANCE * START.zoom
// The distances above suit a wide screen; a narrower window (e.g. two side by
// side) sees less across, so the camera stands further back.
const WIDE_ASPECT = 1.5

// Glide to a distance, and remember it for the hand zoom.
function dollyTo(c, distance, animate) {
  framing.distance = distance
  framing.n++
  c.dollyTo(distance, animate)
}

function goHome(c, fit, animate) {
  c.moveTo(0, OUTSIDE.eyeY, 0, animate)
  dollyTo(c, HOME_DISTANCE * fit, animate)
  const turn = THREE.MathUtils.euclideanModulo(START.azimuth - c.azimuthAngle + Math.PI, Math.PI * 2) - Math.PI
  c.rotateTo(c.azimuthAngle + turn, START.polar, animate)
}

// The reveal ("This is where the other hall placed your material"): a part
// inside the house is looked at from inside its room, not from outside the
// house. The camera stands on the room's far side and looks at the part
// (a wall, a window: straight at it; furniture: from the middle of the room),
// a little back from the part so it can be seen on what it is placed.
// Floors keep their view from above, and the outside parts (façades, roof…)
// their view from outside.
const INSIDE_POLAR = 1.2 // radians from straight up: nearly at eye level
const INSIDE_SPAN = 1.0 // how far back, as a share of the room's depth (1 = over its far wall)
const INSIDE_MIN_DISTANCE = 3
const INSIDE_MARGIN = 0.3
const INSIDE_MAX_DISTANCE = 10
const BASE_FOV = 35 // as set on the Canvas (RoomScene)
const INSIDE_FOV = 60 // a wider lens, so standing in the room still shows the whole part
function setFov(c, fov) {
  if (c.camera.fov === fov) return
  c.camera.fov = fov
  c.camera.updateProjectionMatrix()
}
function insideView(surface, room) {
  if (!surface.box || room.id === OUTSIDE_ID || surface.kind === 'floor') return null
  const x = (surface.box.min[0] + surface.box.max[0]) / 2
  const z = (surface.box.min[2] + surface.box.max[2]) / 2
  const spanX = room.x[1] - room.x[0]
  const spanZ = room.z[1] - room.z[0]
  let azimuth = surface.rotationY
  let span
  if (azimuth != null) {
    span = surface.side === 'East' || surface.side === 'West' ? spanX : spanZ // the room's depth, looking at that wall
  } else {
    const dx = (room.x[0] + room.x[1]) / 2 - x
    const dz = (room.z[0] + room.z[1]) / 2 - z
    azimuth = Math.hypot(dx, dz) < 0.05 ? 0 : Math.atan2(dx, dz)
    span = Math.max(spanX, spanZ)
  }
  const wanted = Math.min(INSIDE_MAX_DISTANCE, Math.max(INSIDE_MIN_DISTANCE, (INSIDE_SPAN * span) / Math.sin(INSIDE_POLAR)))
  const sx = Math.sin(azimuth)
  const sz = Math.cos(azimuth)
  const reachX = sx > 0.001 ? (room.x[1] - INSIDE_MARGIN - x) / sx : sx < -0.001 ? (room.x[0] + INSIDE_MARGIN - x) / sx : Infinity
  const reachZ = sz > 0.001 ? (room.z[1] - INSIDE_MARGIN - z) / sz : sz < -0.001 ? (room.z[0] + INSIDE_MARGIN - z) / sz : Infinity
  const reach = Math.max(Math.min(reachX, reachZ), 0.5)
  const distance = Math.min(wanted, reach / Math.sin(INSIDE_POLAR))
  const closer = surface.kind === 'window' ? Math.min(distance, 4.5) : distance
  return { x, z, azimuth, distance: closer, y: (surface.box.min[1] + surface.box.max[1]) / 2 }
}

function outsideView(surface, room) {
  if (!surface.box || surface.roomId !== OUTSIDE_ID || surface.rotationY != null) return null
  const x = (surface.box.min[0] + surface.box.max[0]) / 2
  const y = (surface.box.min[1] + surface.box.max[1]) / 2
  const z = (surface.box.min[2] + surface.box.max[2]) / 2
  const dx = x - (room.x[0] + room.x[1]) / 2
  const dz = z - (room.z[0] + room.z[1]) / 2
  if (Math.hypot(dx, dz) < 1) return null
  return { x, y, z, azimuth: Math.atan2(dx, dz) }
}

// view: { id, n } (n: pressed again, so the same view glides back too) or null
export function CameraRig({ surfaces, selectedId, view, snap = false, settleKey = null, settling = false }) {
  const controls = useRef()
  const aim = view ? `view:${view.id}:${view.n}` : snap ? `reveal:${selectedId}` : selectedId
  const previousAim = useRef(aim)
  const { size, gl } = useThree()
  const fit = Math.max(1, WIDE_ASPECT / (size.width / size.height))

  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.setTarget(0, OUTSIDE.eyeY, 0, false)
    c.setBoundary(BOUNDS)
    c.rotateTo(START.azimuth, START.polar, false)
  }, [])

  useEffect(() => {
    if (controls.current) dollyTo(controls.current, HOME_DISTANCE * fit, false)
  }, [fit])

  useEffect(() => {
    const c = controls.current
    if (!c || previousAim.current === aim) return
    previousAim.current = aim
    const animate = !snap
    setFov(c, BASE_FOV)

    if (view) {
      const v = VIEWS_BY_ID[view.id]
      c.moveTo((v.x[0] + v.x[1]) / 2, v.eyeY, (v.z[0] + v.z[1]) / 2, animate)
      dollyTo(c, (view.id === OUTSIDE_ID ? HOME_DISTANCE : roomDistance(v) * 0.8) * fit, animate)
      return
    }

    const surface = surfaces.find((s) => s.id === selectedId)
    if (!surface) {
      goHome(c, fit, animate)
      return
    }

    const room = AREAS_BY_ID[snap ? revealRoom(surface) : surface.roomId]
    // `snap` is only on during the reveal (RoomScene): see insideView.
    const inside = snap ? insideView(surface, room) : null
    if (inside) {
      setFov(c, INSIDE_FOV)
      c.moveTo(inside.x, surface.kind === 'wall' ? room.eyeY : inside.y, inside.z, animate)
      dollyTo(c, inside.distance, animate)
      const turn = THREE.MathUtils.euclideanModulo(inside.azimuth - c.azimuthAngle + Math.PI, Math.PI * 2) - Math.PI
      c.rotateTo(c.azimuthAngle + turn, INSIDE_POLAR, animate)
      return
    }
    if (snap && surface.kind === 'floor' && surface.box && surface.roomId !== OUTSIDE_ID) {
      const size = Math.max(surface.box.max[0] - surface.box.min[0], surface.box.max[2] - surface.box.min[2])
      c.moveTo((surface.box.min[0] + surface.box.max[0]) / 2, surface.box.min[1], (surface.box.min[2] + surface.box.max[2]) / 2, animate)
      dollyTo(c, Math.min(roomDistance(room), Math.max(4.5, size * 1.7)) * fit, animate)
      c.rotatePolarTo(0.4, animate)
      return
    }
    const outsideTurn = snap ? outsideView(surface, room) : null
    if (outsideTurn) {
      c.moveTo(outsideTurn.x, outsideTurn.y, outsideTurn.z, animate)
      dollyTo(c, roomDistance(room) * fit * 0.7, animate)
      const turn = THREE.MathUtils.euclideanModulo(outsideTurn.azimuth - c.azimuthAngle + Math.PI, Math.PI * 2) - Math.PI
      c.rotateTo(c.azimuthAngle + turn, surface.kind === 'floor' ? FLOOR_POLAR : INSIDE_POLAR, animate)
      return
    }
    c.moveTo((room.x[0] + room.x[1]) / 2, room.eyeY, (room.z[0] + room.z[1]) / 2, animate)
    dollyTo(c, roomDistance(room) * fit, animate)
    if (surface.kind === 'floor') {
      c.rotatePolarTo(FLOOR_POLAR, animate)
    } else if (surface.rotationY != null) {
      // Take the shortest way round instead of unwinding accumulated turns.
      const delta =
        THREE.MathUtils.euclideanModulo(surface.rotationY - c.azimuthAngle + Math.PI, Math.PI * 2) - Math.PI
      c.rotateTo(c.azimuthAngle + delta, WALL_POLAR, animate)
    }
  }, [aim, view, selectedId, surfaces, fit, snap])

  useEffect(() => {
    const c = controls.current
    if (!c || settleKey === null) return
    c.smoothTime = 1.1
    if (Math.abs(c.azimuthAngle - START.azimuth) < 0.05) {
      c.rotateTo(START.azimuth + 0.45, START.polar - 0.1, false)
      dollyTo(c, HOME_DISTANCE * fit * 1.3, false)
    }
    goHome(c, fit, true)
    const timer = setTimeout(() => {
      c.smoothTime = 0.35
    }, SETTLE_MS)
    return () => {
      clearTimeout(timer)
      c.smoothTime = 0.35
    }
  }, [settleKey, fit])

  // Pinching a trackpad is a wheel with ctrl, which the controls zoom differently
  // (the lens, to the middle): pass it on as a normal wheel.
  useEffect(() => {
    const onWheel = (e) => {
      if (!e.ctrlKey || e.target !== gl.domElement) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const { clientX, clientY, deltaX, deltaY, deltaMode } = e
      e.target.dispatchEvent(new WheelEvent('wheel', { clientX, clientY, deltaX, deltaY, deltaMode, bubbles: true, cancelable: true }))
    }
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => window.removeEventListener('wheel', onWheel, { capture: true })
  }, [gl])

  return (
    <CameraControls
      ref={controls}
      makeDefault
      enabled={!settling}
      dollyToCursor
      minDistance={MIN_DISTANCE}
      maxDistance={MAX_DISTANCE}
      minPolarAngle={0.15}
      maxPolarAngle={1.42}
      smoothTime={0.35}
    />
  )
}
