// The house on the dark stage, as in the game (agora scene/RoomScene.jsx),
// to look at: no hands, no turns.
//   view      { id, n } chosen with the floor buttons, or none: the whole house

import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { CameraControls, Environment, Lightformer, useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { DPR } from '../device'
import { FOOTPRINT, OUTSIDE_ID, SURFACES, VIEWS_BY_ID } from '../house/config/room'
import { Room } from '../house/scene/Room'

const BACKGROUND = '#0e1111'
const SPAN = Math.max(FOOTPRINT.width, FOOTPRINT.depth)
const SHADOW_REACH = SPAN / 2 + 4
const OVERVIEW = { id: OUTSIDE_ID, n: 0 }
const DISTANCE = 5 + 1.4 * SPAN // the whole house, on a wide screen
const WIDE_ASPECT = 1.5 // narrower than this, the camera stands further back
// On a tall screen (a phone): more from the front and from above, where the house
// is narrower, so it can be closer.
const TALL = { azimuth: 0.42, polar: 0.8, closer: 0.8 }

export function HouseScene({ config, glazing, view = OVERVIEW, selectedId, onSelect }) {
  return (
    <>
      <Canvas
        shadows="soft"
        dpr={DPR}
        camera={{ position: [14, 12.5, 17], fov: 35, far: 200 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NeutralToneMapping
        }}
      >
        <color attach="background" args={[BACKGROUND]} />
        <Lighting />
        <Plinth />
        <Suspense fallback={null}>
          <Room
            surfaces={SURFACES}
            config={config}
            glazing={glazing}
            selectedId={selectedId}
            onSelect={onSelect}
            focusRoomId={view.id}
          />
        </Suspense>
        <Camera view={view} />
      </Canvas>
      <Loading />
    </>
  )
}

function Camera({ view }) {
  const ref = useRef()
  const placed = useRef(false) // the first time it jumps there, then it glides
  const aspect = useThree((s) => s.size.width / s.size.height)
  const still = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const v = VIEWS_BY_ID[view.id]
    const tall = aspect < 1
    const fit = Math.max(1, WIDE_ASPECT / aspect) * (tall ? TALL.closer : 1)
    if (tall && !placed.current) c.rotateTo(TALL.azimuth, TALL.polar, false)
    const glide = placed.current && !still.current
    placed.current = true
    c.moveTo((v.x[0] + v.x[1]) / 2, v.eyeY, (v.z[0] + v.z[1]) / 2, glide)
    c.dollyTo(DISTANCE * fit * (view.id === OUTSIDE_ID || aspect > 2.2 ? 1 : 0.8), glide)
  }, [view, aspect])

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={4}
      maxDistance={100}
      minPolarAngle={0.15}
      maxPolarAngle={1.42}
      smoothTime={0.35}
    />
  )
}

// The model is a few MB: a line along the top while it comes in.
export function Loading() {
  const { active, progress } = useProgress()
  if (!active) return null
  return <div className="loading" role="progressbar" aria-label="Loading the house" style={{ width: `${progress}%` }} />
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
