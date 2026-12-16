import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import * as THREE from 'three'
import { DPR } from '../device'
import { houseAt } from '../data/houses'
import { FOOTPRINT, OUTSIDE_ID, SURFACES, VIEWS_BY_ID } from '../house/config/room'
import { Room } from '../house/scene/Room'
import { cutaway } from '../house/scene/cutaway'
import { doors } from '../house/scene/Doors'
import { Reflections } from '../scene/Reflections'
import { Opened } from '../scene/Opened'
import { Ring } from './Ring'
import { pulse } from './pulse'
import { BACKDROP_SHIFT, CUT_SPREAD, DOORS, END, SLIDE_SECONDS, TITLE_SHOWN, INSIDE_SCALE, focusAt, orbitAt, poseAt, smoothstep } from './timeline'

const SPAN = Math.max(FOOTPRINT.width, FOOTPRINT.depth)
const SHADOW_REACH = SPAN / 2 + 4
const DISTANCE = 5 + 1.4 * SPAN
const WIDE_FIT = 0.72
const WIDE_ASPECT = 1.5
const TALL_CLOSER = 0.7
const SLIDE = SPAN * 1.4
const GLIDE = 1.8
const MIN_DISTANCE = 0.6 // how close and how far the visitor can zoom on the street
const MAX_DISTANCE = 120 // a tall phone screen starts further back than 45
const PHONE_TOP_REM = 8.6 // what the buttons cover at the top of a phone, and at the bottom (index.css)
const PHONE_BOTTOM_REM = 5
const SLIDE_SITE = 0.65
const ACTION = CameraControlsImpl.ACTION

export function HallwayHouse({ house, count, auto, still, site, floor, onNext, onTitle }) {
  return (
    <Canvas
      shadows="soft"
      dpr={DPR}
      gl={{ alpha: true }}
      camera={{ fov: 35, near: 0.05, far: 200, position: [14, 12.5, 17] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.localClippingEnabled = true // walls slide down and are cut at the floor (house/scene/foldMotion.js)
        gl.setClearColor(0x000000, 0)
      }}
    >
      <Lighting />
      <Suspense fallback={null}>
        <Stage house={house} count={count} auto={auto} still={still} site={site} floor={floor} onNext={onNext} onTitle={onTitle} />
        <Opened />
      </Suspense>
    </Canvas>
  )
}

function Stage({ house, count, auto, still, site, floor, onNext, onTitle }) {
  const [shown, setShown] = useState(house)
  const [focus, setFocus] = useState(OUTSIDE_ID)
  const group = useRef()
  const controls = useRef()
  const run = useRef({ phase: 'play', at: 0, clock: 0, focus: OUTSIDE_ID, auto, title: true, free: false, placed: false, floor: OUTSIDE_ID, glide: GLIDE, from: null, look: new THREE.Vector3() })
  const lastPosition = useRef(new THREE.Vector3())
  const blur = useRef(0)
  const live = useRef({ house, count, auto, still, site, floor, onNext, onTitle })
  useEffect(() => {
    live.current = { house, count, auto, still, site, floor, onNext, onTitle }
  })
  const { config, glazing } = useMemo(() => houseAt(shown, shown.moves.length), [shown])

  useEffect(() => {
    doors.open = 0
    cutaway.spread = CUT_SPREAD
    return () => {
      cutaway.spread = 0
      cutaway.latch = false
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

    const slideFor = p.site ? SLIDE_SITE : SLIDE_SECONDS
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
      if (r.at >= slideFor) {
        setShown(p.house)
        go('enter')
      }
    } else if (r.at >= slideFor) go('play')

    const T = r.phase === 'play' ? r.at : END
    const title = !playing || TITLE_SHOWN.some(([from, to]) => T >= from && T < to)
    if (title !== r.title) {
      r.title = title
      p.onTitle(title)
    }
    want(playing ? focusAt(T) : p.site ? p.floor : OUTSIDE_ID)
    cutaway.latch = !p.site && playing && T < 12
    cutaway.pace = playing && T >= 12 ? 0.35 : 1

    const [o0, o1] = DOORS.open
    const [c0, c1] = DOORS.close
    if (!playing) doors.open = 0
    else if (T < o0) doors.open = 0
    else if (T < o1) doors.open = smoothstep((T - o0) / (o1 - o0))
    else if (T < c0) doors.open = 1
    else doors.open = Math.max(0, 1 - smoothstep((T - c0) / (c1 - c0)))

    let slide = 0
    if (r.phase === 'leave') slide = -(smoothstep(r.at / slideFor) ** 1.6)
    else if (r.phase === 'enter') slide = 1 - smoothstep(r.at / slideFor) ** 0.6

    const aspect = size.width / size.height
    const tall = aspect < 1
    const fit = tall ? Math.max(1, WIDE_ASPECT / aspect) * TALL_CLOSER : Math.max(WIDE_FIT, (WIDE_FIT * WIDE_ASPECT) / aspect)
    const c = controls.current
    const free = p.site && !(p.auto && !p.still)
    if (c) c.enabled = free
    r.glide = Math.min(GLIDE, r.glide + d)
    let az

    if (free && c) {
      const home = poseAt(0)
      const reach = home.dist * DISTANCE * fit * (tall ? 0.85 : 1.1)
      if (!r.free) {
        r.free = true
        r.floor = OUTSIDE_ID
        if (r.placed) r.glide = 0
        if (r.placed) c.setLookAt(camera.position.x, camera.position.y, camera.position.z, r.look.x, r.look.y, r.look.z, false)
        const [hx, hy, hz] = home.at
        c.setLookAt(
          hx + reach * Math.sin(home.pol) * Math.sin(home.az),
          hy + reach * Math.cos(home.pol),
          hz + reach * Math.sin(home.pol) * Math.cos(home.az),
          hx,
          hy,
          hz,
          r.placed,
        )
        r.placed = true
      }
      if (r.floor !== p.floor) {
        r.floor = p.floor
        const v = VIEWS_BY_ID[p.floor]
        c.moveTo((v.x[0] + v.x[1]) / 2, v.eyeY, (v.z[0] + v.z[1]) / 2, true)
        c.dollyTo(Math.min(MAX_DISTANCE, reach * (p.floor === OUTSIDE_ID ? 1 : 0.8)), true)
      }
      if (camera.view) camera.clearViewOffset()
      if (Math.abs(camera.fov - 35) > 0.01) {
        camera.fov = THREE.MathUtils.damp(camera.fov, 35, 4, d)
        camera.updateProjectionMatrix()
      }
      c.getTarget(r.look)
      az = c.azimuthAngle
    } else {
      if (r.free) {
        r.free = false
        r.glide = 0
        r.from = { position: camera.position.clone(), look: r.look.clone(), fov: camera.fov }
      }
      const view = p.still ? poseAt(5) : r.phase === 'play' && !p.auto ? orbitAt(r.clock) : poseAt(T)
      const inside = Math.min(1, Math.max(0, view.inside))
      const distance = view.dist * (DISTANCE * fit * (1 - inside) + INSIDE_SCALE * inside)
      const [tx, ty, tz] = view.at
      const position = new THREE.Vector3(
        tx + distance * Math.sin(view.pol) * Math.sin(view.az),
        ty + distance * Math.cos(view.pol),
        tz + distance * Math.sin(view.pol) * Math.cos(view.az),
      )
      const look = new THREE.Vector3(tx, ty, tz)
      let fov = view.fov
      // on a tall screen the same lens sees little sideways: open it up inside the house
      if (tall && inside) fov += (Math.min(86, fov * 1.55) - fov) * inside * Math.min(1, (1 - aspect) / 0.4 + 0.4)
      let roll = view.roll
      if (r.from) {
        const k = THREE.MathUtils.smootherstep(r.glide / GLIDE, 0, 1)
        position.lerpVectors(r.from.position, position, k)
        look.lerpVectors(r.from.look, look, k)
        fov = r.from.fov + (fov - r.from.fov) * k
        roll *= k
        if (r.glide >= GLIDE) r.from = null
      }
      r.look.copy(look)
      camera.position.copy(position)
      camera.up.set(0, 1, 0)
      camera.lookAt(look)
      camera.rotateZ(roll)
      camera.fov = fov
      // the house sits a little low, clear of the title on the hallway screen; on a
      // phone, in the middle of the space between the buttons at the top and the
      // bar at the bottom (index.css), which the picture runs behind
      const phone = site && tall && size.width <= 700
      const shift = phone ? (PHONE_TOP_REM - PHONE_BOTTOM_REM) * 8 : size.height * BACKDROP_SHIFT
      camera.setViewOffset(size.width, size.height, 0, -shift, size.width, size.height)
      camera.updateProjectionMatrix()
      az = view.az
    }

    pulse.value = r.glide < GLIDE ? Math.sin((Math.PI * r.glide) / GLIDE) : 0
    const speed = camera.position.distanceTo(lastPosition.current) / d
    lastPosition.current.copy(camera.position)
    blur.current = THREE.MathUtils.damp(blur.current, r.phase === 'play' && !p.site ? Math.min(7, Math.max(0, speed - 4) * 0.22) : 0, 8, d)
    gl.domElement.style.filter = blur.current > 0.4 ? `blur(${blur.current.toFixed(1)}px)` : 'none'

    group.current.position.set(Math.cos(az) * slide * SLIDE, 0, -Math.sin(az) * slide * SLIDE)
  })

  return (
    <>
      {site && (
        <>
          <CameraControls ref={controls} minDistance={MIN_DISTANCE} maxDistance={MAX_DISTANCE} minPolarAngle={0.1} maxPolarAngle={1.5} smoothTime={0.3} mouseButtons={{ left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.NONE }} touches={{ one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_TRUCK, three: ACTION.NONE }} />
          <Zoom controls={controls} />
        </>
      )}
      <Ring />
      <group ref={group}>
        <Ground />
        <Room key={shown.number} surfaces={SURFACES} config={config} glazing={glazing} focusRoomId={focus} />
      </group>
    </>
  )
}

function Zoom({ controls }) {
  const element = useThree((s) => s.gl.domElement)
  useEffect(() => {
    const touches = new Map()
    let pinch = 0
    const apart = () => {
      const [a, b] = [...touches.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    // Zooming moves the wanted distance on from the last wanted one, not from where the
    // camera has got to: the camera glides, so working from where it is made every small
    // pinch step start over and the zoom hardly moved.
    let wanted = 0
    let wantedAt = 0
    const zoom = (factor) => {
      const c = controls.current
      if (!c) return
      const now = performance.now()
      if (!wanted || now - wantedAt > 400) wanted = c.distance
      wanted = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, wanted * factor))
      wantedAt = now
      c.dollyTo(wanted, true)
    }
    const onWheel = (e) => {
      e.preventDefault()
      zoom(Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025)))
    }
    const onDown = (e) => {
      if (e.pointerType !== 'touch') return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) pinch = apart()
    }
    const onMove = (e) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size !== 2) return
      const now = apart()
      if (pinch > 0 && now > 0) zoom(pinch / now)
      pinch = now
    }
    const onUp = (e) => {
      touches.delete(e.pointerId)
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    element.addEventListener('pointerdown', onDown)
    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerup', onUp)
    element.addEventListener('pointercancel', onUp)
    return () => {
      element.removeEventListener('wheel', onWheel)
      element.removeEventListener('pointerdown', onDown)
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerup', onUp)
      element.removeEventListener('pointercancel', onUp)
    }
  }, [element, controls])
  return null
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
