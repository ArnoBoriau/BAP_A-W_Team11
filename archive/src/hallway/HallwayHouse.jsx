import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DPR } from '../device'
import { houseAt } from '../data/houses'
import { FOOTPRINT, OUTSIDE_ID, SURFACES } from '../house/config/room'
import { Room } from '../house/scene/Room'
import { cutaway } from '../house/scene/cutaway'
import { doors } from '../house/scene/Doors'
import { Reflections } from '../scene/HouseScene'
import { Opened } from '../scene/Opened'
import { Ring } from './Ring'
import { BACKDROP_SHIFT, CUT_SPREAD, DOORS, END, SLIDE_SECONDS, TITLE_SHOWN, focusAt, orbitAt, poseAt, smoothstep } from './timeline'

const SPAN = Math.max(FOOTPRINT.width, FOOTPRINT.depth)
const SHADOW_REACH = SPAN / 2 + 4
const DISTANCE = 5 + 1.4 * SPAN
const WIDE_FIT = 0.72
const WIDE_ASPECT = 1.5
const TALL_CLOSER = 0.7
const SLIDE = SPAN * 1.4

export function HallwayHouse({ house, count, auto, still, onNext, onTitle }) {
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
        <Stage house={house} count={count} auto={auto} still={still} onNext={onNext} onTitle={onTitle} />
        <Opened />
      </Suspense>
    </Canvas>
  )
}

function Stage({ house, count, auto, still, onNext, onTitle }) {
  const [shown, setShown] = useState(house)
  const [focus, setFocus] = useState(OUTSIDE_ID)
  const group = useRef()
  const run = useRef({ phase: 'play', at: 0, clock: 0, focus: OUTSIDE_ID, auto, title: true })
  const lastPosition = useRef(new THREE.Vector3())
  const blur = useRef(0)
  const live = useRef({ house, count, auto, still, onNext, onTitle })
  useEffect(() => {
    live.current = { house, count, auto, still, onNext, onTitle }
  })
  const { config, glazing } = useMemo(() => houseAt(shown, shown.moves.length), [shown])

  useEffect(() => {
    doors.open = 0
    cutaway.spread = CUT_SPREAD
    return () => {
      cutaway.spread = 0
    }
  }, [])

  useFrame(({ camera, size, gl }, delta) => {
    const r = run.current
    const p = live.current
    const d = Math.min(delta, 0.05)
    const go = (phase) => {
      r.phase = phase
      r.at = 0
    }
    const want = (id) => {
      if (r.focus === id) return
      r.focus = id
      setFocus(id)
    }

    r.at += d
    r.clock += d
    const busy = r.phase === 'leave' || r.phase === 'enter'
    if (!busy && p.house.number !== shown.number) go('leave')
    else if (!busy && p.auto !== r.auto) {
      r.auto = p.auto
      go('play')
    }

    const playing = r.phase === 'play' && p.auto && !p.still
    if (r.phase === 'play') {
      if (playing && r.at >= END) {
        if (p.count > 1) {
          p.onNext()
          go('leave')
        } else go('play')
      }
    } else if (r.phase === 'leave') {
      if (r.at >= SLIDE_SECONDS) {
        setShown(p.house)
        go('enter')
      }
    } else if (r.at >= SLIDE_SECONDS) go('play')

    const T = r.phase === 'play' ? r.at : END
    const title = !playing || TITLE_SHOWN.some(([from, to]) => T >= from && T < to)
    if (title !== r.title) {
      r.title = title
      p.onTitle(title)
    }
    want(playing ? focusAt(T) : OUTSIDE_ID)

    const [o0, o1] = DOORS.open
    const [c0, c1] = DOORS.close
    if (!playing) doors.open = 0
    else if (T < o0) doors.open = 0
    else if (T < o1) doors.open = smoothstep((T - o0) / (o1 - o0))
    else if (T < c0) doors.open = 1
    else doors.open = Math.max(0, 1 - smoothstep((T - c0) / (c1 - c0)))

    let slide = 0
    if (r.phase === 'leave') slide = -(smoothstep(r.at / SLIDE_SECONDS) ** 1.6)
    else if (r.phase === 'enter') slide = 1 - smoothstep(r.at / SLIDE_SECONDS) ** 0.6

    const aspect = size.width / size.height
    const tall = aspect < 1
    const fit = tall ? Math.max(1, WIDE_ASPECT / aspect) * TALL_CLOSER : Math.max(WIDE_FIT, (WIDE_FIT * WIDE_ASPECT) / aspect)
    const view = p.still ? poseAt(5) : r.phase === 'play' && !p.auto ? orbitAt(r.clock) : poseAt(T)
    const distance = view.dist * DISTANCE * fit
    const [tx, ty, tz] = view.at
    camera.position.set(
      tx + distance * Math.sin(view.pol) * Math.sin(view.az),
      ty + distance * Math.cos(view.pol),
      tz + distance * Math.sin(view.pol) * Math.cos(view.az),
    )
    camera.up.set(0, 1, 0)
    camera.lookAt(tx, ty, tz)
    camera.rotateZ(view.roll)
    camera.fov = view.fov
    camera.setViewOffset(size.width, size.height, 0, -size.height * BACKDROP_SHIFT, size.width, size.height)
    camera.updateProjectionMatrix()
    const speed = camera.position.distanceTo(lastPosition.current) / d
    lastPosition.current.copy(camera.position)
    blur.current = THREE.MathUtils.damp(blur.current, r.phase === 'play' ? Math.min(7, Math.max(0, speed - 4) * 0.22) : 0, 8, d)
    gl.domElement.style.filter = blur.current > 0.4 ? `blur(${blur.current.toFixed(1)}px)` : 'none'

    group.current.position.set(Math.cos(view.az) * slide * SLIDE, 0, -Math.sin(view.az) * slide * SLIDE)
  })

  return (
    <>
      <Ring />
      <group ref={group}>
        <Ground />
        <Room key={shown.number} surfaces={SURFACES} config={config} glazing={glazing} focusRoomId={focus} />
      </group>
    </>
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
      <hemisphereLight args={['#ffffff', '#9a9a94', 1.3]} />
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
