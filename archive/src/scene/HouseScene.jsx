// The house on the dark stage, as in the game (agora scene/RoomScene.jsx),
// to look at: no hands, no turns.
//   view      { id, n } chosen with the floor buttons, or none: the whole house
//   walking   the camera walks through the house (street/walkthrough.js), and
//             calls onWalked when it's back out; onRoom(label) on the way
//   spot      a surface's id: stand in front of it (spots.js)
// Close up (walking or at a spot) the house is drawn as on the street, with its
// doors open and no walls folding away; `step`: how far it had got.

import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { DPR } from '../device'
import { FOOTPRINT, OUTSIDE_ID, SURFACES, VIEWS_BY_ID } from '../house/config/room'
import { Room } from '../house/scene/Room'
import { StreetHouse } from '../street/StreetHouse'
import { WALK_SECONDS, walkAt } from '../street/walkthrough'
import { Opened } from './Opened'
import { spotOf } from './spots'

const BACKGROUND = '#0e1111'
const SPAN = Math.max(FOOTPRINT.width, FOOTPRINT.depth)
const SHADOW_REACH = SPAN / 2 + 4
const OVERVIEW = { id: OUTSIDE_ID, n: 0 }
const DISTANCE = 5 + 1.4 * SPAN // the whole house, on a wide screen
const WIDE_ASPECT = 1.5 // narrower than this, the camera stands further back
// On a tall screen (a phone): more from the front and from above, where the house
// is narrower, so it can be closer.
const TALL = { azimuth: 0.42, polar: 0.8, closer: 0.8 }
const LENS = { outside: 35, inside: 62, spot: 55 } // field of view, degrees
const BLEND = 1.5 // seconds: from where the camera was onto the walk
const TURN = 3 // higher = it turns to where it's going faster, on the walk
const LAMP = 14 // a light that comes along, close up, so the rooms aren't dark

export function HouseScene({ config, glazing, view = OVERVIEW, selectedId, onSelect, house, step, walking = false, spot = null, onWalked, onRoom }) {
  const close = walking || !!spot
  return (
    <Canvas
      shadows="soft"
      dpr={DPR}
      camera={{ position: [14, 12.5, 17], fov: LENS.outside, near: 0.05, far: 200 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.localClippingEnabled = true // walls slide down and are cut at the floor (house/scene/foldMotion.js)
      }}
    >
      <color attach="background" args={[BACKGROUND]} />
      <Lighting />
      <Plinth />
      <Suspense fallback={null}>
        {close ? (
          <StreetHouse house={house} step={step} open />
        ) : (
          <Room
            surfaces={SURFACES}
            config={config}
            glazing={glazing}
            selectedId={selectedId}
            onSelect={onSelect}
            focusRoomId={view.id}
          />
        )}
        <Opened />
      </Suspense>
      <Camera view={view} walking={walking} spot={spot} onWalked={onWalked} onRoom={onRoom} />
    </Canvas>
  )
}

function Camera({ view, walking, spot, onWalked, onRoom }) {
  const ref = useRef()
  const lamp = useRef()
  const placed = useRef(false) // the first time it jumps there, then it glides
  const aspect = useThree((s) => s.size.width / s.size.height)
  const still = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches)
  const close = walking || !!spot
  const at = useMemo(() => (spot ? spotOf(spot) : null), [spot])

  // The whole house, or a floor of it.
  useEffect(() => {
    const c = ref.current
    if (!c || close) return
    const v = VIEWS_BY_ID[view.id]
    const tall = aspect < 1
    const fit = Math.max(1, WIDE_ASPECT / aspect) * (tall ? TALL.closer : 1)
    if (tall && !placed.current) c.rotateTo(TALL.azimuth, TALL.polar, false)
    const glide = placed.current && !still.current
    placed.current = true
    c.moveTo((v.x[0] + v.x[1]) / 2, v.eyeY, (v.z[0] + v.z[1]) / 2, glide)
    c.dollyTo(DISTANCE * fit * (view.id === OUTSIDE_ID || aspect > 2.2 ? 1 : 0.8), glide)
  }, [view, aspect, close])

  // Over to one part of it.
  useEffect(() => {
    const c = ref.current
    if (!c || !at || walking) return
    c.setLookAt(...at.position, ...at.target, !still.current)
  }, [at, walking])

  // The walk: from where the camera is onto the way through the house.
  const walk = useRef(null) // { since, from, look, room, done }
  useFrame(({ camera, clock }, delta) => {
    const c = ref.current
    const now = clock.elapsedTime
    let fov = at ? (at.inside ? LENS.spot : LENS.outside) : LENS.outside
    if (walking) {
      walk.current ??= { since: now, from: camera.position.clone(), look: c.getTarget(new THREE.Vector3()), room: null, done: false }
      const w = walk.current
      const t = now - w.since
      const step = walkAt(t, 0)
      const k = THREE.MathUtils.smootherstep(t / BLEND, 0, 1)
      const position = w.from.clone().lerp(new THREE.Vector3(...step.position), k)
      // what it looks at follows a little behind: no sudden turns
      const [tx, ty, tz] = step.target
      w.look.set(THREE.MathUtils.damp(w.look.x, tx, TURN, delta), THREE.MathUtils.damp(w.look.y, ty, TURN, delta), THREE.MathUtils.damp(w.look.z, tz, TURN, delta))
      c.setLookAt(position.x, position.y, position.z, w.look.x, w.look.y, w.look.z, false)
      fov = LENS.outside + (LENS.inside - LENS.outside) * step.wide * k
      if (step.caption !== w.room) onRoom?.((w.room = step.caption))
      if (t >= WALK_SECONDS && !w.done) {
        w.done = true
        onWalked?.()
      }
    } else if (walk.current) {
      if (walk.current.room) onRoom?.(null)
      walk.current = null
    }
    const lens = still.current ? fov : THREE.MathUtils.damp(camera.fov, fov, 4, delta)
    if (Math.abs(camera.fov - lens) > 0.01) {
      camera.fov = lens
      camera.updateProjectionMatrix()
    }
    const l = lamp.current
    l.position.set(camera.position.x, camera.position.y + 0.4, camera.position.z)
    l.intensity = THREE.MathUtils.damp(l.intensity, close ? LAMP : 0, 3, delta)
  })

  return (
    <>
      <CameraControls
        ref={ref}
        makeDefault
        enabled={!walking}
        minDistance={close ? 0.05 : 4}
        maxDistance={100}
        minPolarAngle={close ? 0.05 : 0.15}
        maxPolarAngle={close ? Math.PI - 0.05 : 1.42}
        smoothTime={close ? 0.6 : 0.35}
      />
      <pointLight ref={lamp} color="#fff3e2" intensity={0} distance={9} decay={1.6} />
    </>
  )
}

function Lighting() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#3a3a36', 1.2]} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={2.2}
        color="#fffaf2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
      />
      <Reflections />
    </>
  )
}

// The light panels that shiny materials reflect.
export function Reflections() {
  return (
    <Environment resolution={256}>
      <Lightformer form="rect" intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      <Lightformer form="rect" intensity={1.2} position={[-8, 2, 4]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="rect" intensity={0.8} position={[8, 2, -4]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="ring" color="#fff4e6" intensity={1.5} position={[4, 5, 8]} scale={3} />
    </Environment>
  )
}

function Plinth() {
  const margin = 1.4
  const height = 0.35
  return (
    <mesh position={[FOOTPRINT.centre[0], -height / 2, FOOTPRINT.centre[1]]} receiveShadow>
      <boxGeometry args={[FOOTPRINT.width + margin, height, FOOTPRINT.depth + margin]} />
      <meshStandardMaterial color="#1d1d1b" roughness={0.9} />
    </mesh>
  )
}
