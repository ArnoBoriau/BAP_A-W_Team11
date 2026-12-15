import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DPR } from '../device'
import { houseAt } from '../data/houses'
import { FOOTPRINT, OUTSIDE_ID, SURFACES, VIEWS_BY_ID } from '../house/config/room'
import { Room } from '../house/scene/Room'
import { doors } from '../house/scene/Doors'
import { Reflections } from '../scene/HouseScene'
import { Opened } from '../scene/Opened'
import { CLOSER, DOORS_CLOSE_SECONDS, DOORS_OPEN_SECONDS, LENGTH, POLAR, SPIN_SECONDS, START_AZIMUTH } from './timeline'

const SPAN = Math.max(FOOTPRINT.width, FOOTPRINT.depth)
const SHADOW_REACH = SPAN / 2 + 4
const DISTANCE = 5 + 1.4 * SPAN
const WIDE_FIT = 0.72
const WIDE_ASPECT = 1.5
const TALL = { closer: 1.05, polar: 0.95 }
const INSIDE = 'floor-ground'
const SLIDE = SPAN * 1.4
const smooth = (t) => THREE.MathUtils.smootherstep(t, 0, 1)

export function HallwayHouse({ house, count, auto, still, onNext }) {
  return (
    <Canvas
      shadows="soft"
      dpr={DPR}
      gl={{ alpha: true }}
      camera={{ fov: 35, near: 0.05, far: 200, position: [14, 12.5, 17] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.setClearColor(0x000000, 0)
      }}
    >
      <Lighting />
      <Suspense fallback={null}>
        <Stage house={house} count={count} auto={auto} still={still} onNext={onNext} />
        <Opened />
      </Suspense>
    </Canvas>
  )
}

function Stage({ house, count, auto, still, onNext }) {
  const [shown, setShown] = useState(house)
  const [focus, setFocus] = useState(OUTSIDE_ID)
  const group = useRef()
  const run = useRef({ phase: 'turn', at: 0, angle: START_AZIMUTH, lift: 0, auto })
  const live = useRef({ house, count, auto, still, onNext })
  useEffect(() => {
    live.current = { house, count, auto, still, onNext }
  })
  const { config, glazing } = useMemo(() => houseAt(shown, shown.moves.length), [shown])

  useEffect(() => {
    doors.open = 0
  }, [])

  useFrame(({ camera, size }, delta) => {
    const r = run.current
    const p = live.current
    const d = Math.min(delta, 0.05)

    const go = (phase) => {
      r.phase = phase
      r.at = 0
      const next = phase === 'cut' || phase === 'doors' ? INSIDE : OUTSIDE_ID
      setFocus((now) => (now === next ? now : next))
    }

    r.at += d
    const busy = r.phase === 'leave' || r.phase === 'enter'
    if (!busy && p.house.number !== shown.number) go('leave')
    else if (!busy && p.auto !== r.auto) {
      r.auto = p.auto
      go('turn')
    }

    if (r.phase === 'turn') {
      if (p.auto && !p.still && r.at >= LENGTH.turn) go('cut')
    } else if (r.phase === 'cut') {
      if (r.at >= LENGTH.cut) go('doors')
    } else if (r.phase === 'doors') {
      if (r.at >= LENGTH.doors) go('rise')
    } else if (r.phase === 'rise') {
      if (r.at >= LENGTH.rise) {
        if (p.count > 1) {
          p.onNext()
          go('leave')
        } else go('turn')
      }
    } else if (r.phase === 'leave') {
      if (r.at >= LENGTH.leave) {
        setShown(p.house)
        go('enter')
      }
    } else if (r.phase === 'enter' && r.at >= LENGTH.enter) go('turn')

    const inside = r.phase === 'cut' || r.phase === 'doors'
    const spin = p.still ? 0 : (Math.PI * 2) / SPIN_SECONDS
    r.angle += d * spin * (inside ? 0.45 : 1)
    r.lift = THREE.MathUtils.damp(r.lift, inside ? 1 : 0, 1.6, d)

    if (r.phase === 'doors') doors.open = r.at < DOORS_OPEN_SECONDS ? smooth(r.at / DOORS_OPEN_SECONDS) : 1
    else if (r.phase === 'rise') doors.open = Math.max(0, 1 - smooth(r.at / DOORS_CLOSE_SECONDS))
    else doors.open = 0

    let slide = 0
    if (r.phase === 'leave') slide = -(smooth(r.at / LENGTH.leave) ** 1.6)
    else if (r.phase === 'enter') slide = 1 - smooth(r.at / LENGTH.enter) ** 0.6

    const aspect = size.width / size.height
    const tall = aspect < 1
    const fit = tall ? Math.max(1, WIDE_ASPECT / aspect) * TALL.closer : Math.max(WIDE_FIT, (WIDE_FIT * WIDE_ASPECT) / aspect)
    const v = VIEWS_BY_ID[OUTSIDE_ID]
    const target = new THREE.Vector3((v.x[0] + v.x[1]) / 2, v.eyeY, (v.z[0] + v.z[1]) / 2)
    const polar = THREE.MathUtils.lerp(tall ? TALL.polar : POLAR.outside, POLAR.inside, r.lift)
    const distance = DISTANCE * fit * THREE.MathUtils.lerp(1, CLOSER, r.lift)
    const az = r.angle
    camera.position.set(
      target.x + distance * Math.sin(polar) * Math.sin(az),
      target.y + distance * Math.cos(polar),
      target.z + distance * Math.sin(polar) * Math.cos(az),
    )
    camera.lookAt(target)

    group.current.position.set(Math.cos(az) * slide * SLIDE, 0, -Math.sin(az) * slide * SLIDE)
  })

  return (
    <group ref={group}>
      <Ground />
      <Room key={shown.number} surfaces={SURFACES} config={config} glazing={glazing} focusRoomId={focus} />
    </group>
  )
}

function Ground() {
  return (
    <mesh position={[FOOTPRINT.centre[0], -0.01, FOOTPRINT.centre[1]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[FOOTPRINT.width + 6, FOOTPRINT.depth + 6]} />
      <shadowMaterial transparent opacity={0.32} />
    </mesh>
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
