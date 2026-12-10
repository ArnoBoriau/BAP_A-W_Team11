// The front page: every house in a row along a street at night, the newest at
// the end, next to an empty plot for the next one. Walk along it with scroll,
// drag, swipe or ← →; click a house to visit it.
// A house built while you watch comes up out of the ground on the empty plot. If
// you're at the end of the street, you walk along to it.
// Left alone for a while, the street shows itself: the camera walks from house
// to house, and each one is built again, move by move, as it gets there. Any
// touch, scroll or key and you're walking yourself again.

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { DPR, HANDHELD } from '../device'
import { dateOf, timeOf } from '../data/houses'
import { Strip } from '../ui/Strip'
import { useIdle } from '../useIdle'
import { FOOTPRINT } from '../house/config/room'
import { Reflections } from '../scene/HouseScene'
import { Opened } from '../scene/Opened'
import { FAR_PAVEMENT_Z, IN_SIGHT, LOT, PAVEMENT, PLOT, ROAD, houseX, place, viewFrom } from './layout'
import { StreetHouse } from './StreetHouse'

const BACKGROUND = '#0e1111'
const WHEEL = 0.02 // metres per pixel scrolled
const DRAG = 0.04 // metres per pixel dragged
const SWIPE = 0.6 // of the screen's width: a swipe that long is one house
const FLICK = 30 // px: any swipe longer than this goes at least to the next house
const CLICK = 6 // px: moved less than this, it's a click
const GLIDE = 4 // higher = the camera follows faster
const SHADOW_REACH = LOT * 2.4

// The tour, when nobody's there
const IDLE_MS = 20000 // left alone this long, it starts
// ?tour in the address (localhost:5173/?tour#/): it starts after a second, and
// also where motion is reduced. For the big screen, and to try it out.
const FORCED = new URLSearchParams(location.search).has('tour')
const TOUR_GLIDE = 1.4 // slower than walking yourself
const ARRIVE_MS = 2200 // the camera getting there and the bare house coming up
const BUILD_MS = 12000 // the whole house being built, about
const MOVE_MS = [90, 380] // min, max per move
const HOLD_MS = 4000 // the finished house, before the next one
const CUT_MS = 500 // the end of the street: fade out, back to the first house

const still = matchMedia('(prefers-reduced-motion: reduce)')
const visit = (house) => (location.hash = `#/${house.number}`)

export function Street({ houses }) {
  const last = houses.length - 1
  // The house you're at; to begin with the one you just visited, or the newest.
  const [focus, setFocus] = useState(() => {
    const index = houses.findIndex((h) => h.number === place.number)
    return index < 0 ? last : index
  })
  // Where the camera is going (metres along the street). Not React state: it
  // changes with every pixel you scroll.
  const walk = useRef(null)
  walk.current ??= { to: houseX(focus) }

  const walkTo = useCallback(
    (x) => {
      walk.current.to = THREE.MathUtils.clamp(x, 0, houseX(last))
      setFocus(Math.round(walk.current.to / LOT))
    },
    [last],
  )

  // The houses that were here when you came; newer ones rise.
  const [known] = useState(() => new Set(houses.map((h) => h.number)))

  // The street grew: walk along, if you were at its end.
  const [end, setEnd] = useState(last)
  if (end !== last) {
    setEnd(last)
    if (focus === end) setFocus(last)
  }
  const wasEnd = useRef(last)
  useEffect(() => {
    if (wasEnd.current !== last && focus === last) walk.current.to = houseX(last)
    wasEnd.current = last
  }, [last, focus])

  useEffect(() => {
    place.number = houses[focus].number
  }, [houses, focus])

  // The tour. `step`: how far the house you're at is built again; null: all.
  const touring = useIdle(FORCED ? 1000 : IDLE_MS) && (FORCED || !still.matches)
  const [step, setStep] = useState(null)
  const [cut, setCut] = useState(false)
  useEffect(() => {
    walk.current.glide = touring ? TOUR_GLIDE : GLIDE
    if (!touring) return
    const total = houses[focus].moves.length
    const pace = THREE.MathUtils.clamp(BUILD_MS / total, ...MOVE_MS)
    let timer
    const later = (fn, ms) => (timer = setTimeout(fn, ms))
    const build = (n) => {
      setStep(n)
      if (n < total) later(() => build(n + 1), n ? pace : ARRIVE_MS)
      else later(onward, HOLD_MS)
    }
    const onward = () => {
      if (focus < last) return walkTo(houseX(focus + 1))
      setCut(true)
      later(() => {
        walk.current.jumps = (walk.current.jumps ?? 0) + 1 // no gliding past every house
        walkTo(0)
        setCut(false)
      }, CUT_MS)
    }
    later(() => build(0), 0)
    return () => {
      clearTimeout(timer)
      setStep(null)
      setCut(false)
    }
  }, [touring, focus, last, houses, walkTo])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') walkTo(houseX(focus - 1))
      if (e.key === 'ArrowRight') walkTo(houseX(focus + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [walkTo, focus])

  // Drag or swipe. (The wheel needs a real listener: React's can't stop the
  // browser from swiping back a page.)
  const drag = useRef(null)
  const stage = useRef(null)
  useEffect(() => {
    const el = stage.current
    const onWheel = (e) => {
      if (e.ctrlKey) return // pinching the page
      e.preventDefault()
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      walkTo(walk.current.to + d * (e.deltaMode ? 16 : 1) * WHEEL)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [walkTo])
  // A swipe ends at a house: where it got to, or else the next one that way.
  const drop = (e) => {
    const d = drag.current
    if (!d || !e.isPrimary) return
    drag.current = null
    if (!d.touch || Math.abs(d.dx) < FLICK) return
    const start = Math.round(d.from / LOT)
    const got = Math.round((d.from - d.dx * d.speed) / LOT)
    walkTo(houseX(got === start ? start - Math.sign(d.dx) : got))
  }
  const dragging = {
    onPointerDown: (e) => {
      if (!e.isPrimary) return // a second finger
      const touch = e.pointerType === 'touch'
      drag.current = { x: e.clientX, dx: 0, touch, from: walk.current.to, speed: touch ? LOT / (window.innerWidth * SWIPE) : DRAG }
    },
    onPointerMove: (e) => {
      const d = drag.current
      if (!d || !e.isPrimary) return
      if (!e.buttons) return void (drag.current = null)
      d.dx = e.clientX - d.x
      walkTo(d.from - d.dx * d.speed)
    },
    onPointerUp: drop,
    onPointerCancel: drop,
  }

  const house = houses[focus]
  const first = Math.max(0, focus - IN_SIGHT.before)
  return (
    <main className="street" data-touring={touring} data-cut={cut}>
      <div className="street__stage" ref={stage} {...dragging}>
        <Canvas
          shadows="soft"
          dpr={DPR}
          camera={{ fov: 35, far: 260 }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NeutralToneMapping
          }}
        >
          <color attach="background" args={[BACKGROUND]} />
          <fog attach="fog" args={[BACKGROUND, 60, 140]} />
          <Walker walk={walk} />
          <Ground x={houseX(focus)} />
          <Reflections />
          {houses.slice(first, focus + IN_SIGHT.after + 1).map((h, i) => (
            <Plot
              key={h.number}
              x={houseX(first + i)}
              onClick={(e) => {
                e.stopPropagation()
                if (e.delta < CLICK) visit(h)
              }}
            >
              {/* its own Suspense: a house coming in doesn't blank the street */}
              <Suspense fallback={null}>
                <StreetHouse house={h} step={first + i === focus ? step : null} rising={!known.has(h.number) && !still.matches} />
                <Opened />
              </Suspense>
            </Plot>
          ))}
          <Plot key="next" x={houseX(houses.length)} empty />
        </Canvas>
      </div>

      <header className="street__head">
        <p className="eyebrow">agora. at ARCHITECT@WORK</p>
        <h1>The houses you built together</h1>
        <p className="street__tour" aria-hidden={!touring}>
          Touch, scroll or press a key to walk the street yourself
        </p>
      </header>

      <nav className="street__foot" aria-label="Houses">
        <button type="button" className="quiet street__step" disabled={focus === 0} onClick={() => walkTo(houseX(focus - 1))} aria-label="Previous house">
          ←
        </button>
        <a className="street__house" href={`#/${house.number}`}>
          <span className="street__name">House {house.number}</span>
          <span className="street__meta">
            {dateOf(house.startedAt)}, {timeOf(house.startedAt)}
          </span>
          <span className="street__progress">
            <Strip moves={house.moves} step={step ?? house.moves.length} />
          </span>
        </a>
        <button type="button" className="quiet street__step" disabled={focus === last} onClick={() => walkTo(houseX(focus + 1))} aria-label="Next house">
          →
        </button>
      </nav>
    </main>
  )
}

// The camera, and the light that comes along, so the shadows stay sharp
// without one enormous shadow map for the whole street.
function Walker({ walk }) {
  const light = useRef()
  const at = useRef(null) // where the camera is
  const jumped = useRef(0)
  useFrame(({ camera, size }, delta) => {
    const { to, glide = GLIDE, jumps = 0 } = walk.current
    const jump = at.current === null || still.matches || jumped.current !== jumps
    jumped.current = jumps
    at.current = jump ? to : THREE.MathUtils.damp(at.current, to, glide, delta)
    const x = at.current
    const view = viewFrom(x, size.width / size.height)
    camera.position.set(...view.position)
    camera.lookAt(...view.target)
    const l = light.current
    l.target.position.set(x - LOT, 0, 0)
    l.target.updateMatrixWorld()
    l.position.set(x - LOT + 18, 30, 12) // from where it shines on the house you visit
  })
  return (
    <>
      <hemisphereLight args={['#ffffff', '#3a3a36', 1.2]} />
      <directionalLight
        ref={light}
        intensity={2.2}
        color="#fffaf2"
        castShadow
        shadow-mapSize={HANDHELD ? [2048, 2048] : [4096, 4096]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
        shadow-camera-far={90}
      />
    </>
  )
}

// A piece of ground with a house on it, or only its outline.
function Plot({ x, empty, children, onClick }) {
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <group position-x={x}>
      {children}
      {/* one box to click, rather than every triangle of the house */}
      {children && (
        <mesh
          position={[FOOTPRINT.centre[0], 3.3, FOOTPRINT.centre[1]]}
          visible={false}
          onClick={onClick}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <boxGeometry args={[PLOT.width, 7, PLOT.depth]} />
        </mesh>
      )}
      <mesh position={[FOOTPRINT.centre[0], -PLOT.height / 2, FOOTPRINT.centre[1]]} receiveShadow>
        <boxGeometry args={[PLOT.width, PLOT.height, PLOT.depth]} />
        <meshStandardMaterial color="#1d1d1b" roughness={0.9} />
        {empty && <Edges color="#9ec5ff" />}
      </mesh>
    </group>
  )
}

// The road and its pavements: a long piece that comes along a house at a time,
// so it has no end.
const LENGTH = LOT * 24
const DASH = LOT / 6
function Ground({ x }) {
  const lamps = Array.from({ length: 12 }, (_, i) => (i - 8) * LOT - LOT / 2)
  const dashes = Array.from({ length: 100 }, (_, i) => (i - 65) * DASH)
  return (
    <group position={[x, -PLOT.height, 0]}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[LENGTH, 300]} />
        <meshStandardMaterial color="#171a1a" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, ROAD.z]} receiveShadow>
        <planeGeometry args={[LENGTH, ROAD.width]} />
        <meshStandardMaterial color="#222525" roughness={1} />
      </mesh>
      {[PAVEMENT.z, FAR_PAVEMENT_Z].map((z) => (
        <mesh key={z} position={[0, 0.06, z]} receiveShadow>
          <boxGeometry args={[LENGTH, 0.12, PAVEMENT.width]} />
          <meshStandardMaterial color="#3a3c3a" roughness={0.95} />
        </mesh>
      ))}
      {dashes.map((dx) => (
        <mesh key={dx} rotation-x={-Math.PI / 2} position={[dx, 0.03, ROAD.z]}>
          <planeGeometry args={[1.4, 0.12]} />
          <meshBasicMaterial color="#77766f" />
        </mesh>
      ))}
      {lamps.map((lx) => (
        <group key={lx} position={[lx + FOOTPRINT.centre[0], 0, PAVEMENT.z - 0.8]}>
          <mesh position-y={2.1} castShadow>
            <cylinderGeometry args={[0.05, 0.07, 4.2]} />
            <meshStandardMaterial color="#4a4c4a" roughness={0.6} />
          </mesh>
          <mesh position-y={4.35}>
            <sphereGeometry args={[0.22, 16, 12]} />
            <meshBasicMaterial color="#ffe9c9" />
          </mesh>
        </group>
      ))}
    </group>
  )
}
