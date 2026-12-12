// The front page: every house in a row along a street at night, the newest at
// the end, next to an empty plot for the next one. Walk along it with scroll,
// drag, swipe or ← →; click a house to visit it.
// A house built while you watch comes up out of the ground on the empty plot. If
// you're at the end of the street, you walk along to it.
// Left alone for a while, the street shows itself: house after house, the
// camera walks in through the front door, through every room and back out, as
// in a video of a house for sale (walkthrough.js). Only that house is there: no
// street, no neighbours. From one house to the next the pixels of the game's
// particles screens take the house away and bring in the next one, with the
// material laser (Between.jsx). The street is for finding your
// way. Any touch, scroll or key and you're walking yourself again.

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { DPR, HANDHELD } from '../device'
import { dateOf, timeOf } from '../data/houses'
import { useIdle } from '../useIdle'
import { FOOTPRINT } from '../house/config/room'
import { Reflections } from '../scene/HouseScene'
import { Opened } from '../scene/Opened'
import { FAR_PAVEMENT_Z, IN_SIGHT, LOT, PAVEMENT, PLOT, ROAD, houseX, place, viewFrom } from './layout'
import { Between } from './Between'
import { StreetHouse } from './StreetHouse'
import { WALK_SECONDS, walkAt } from './walkthrough'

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
const HOLD_MS = 400 // the walk over, before the pixels take the house
const LENS = { street: 35, inside: 62 } // field of view, degrees: wider in the rooms
const EASE_IN = 0.7 // higher = it goes from the walk back to the street view faster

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

  // The tour: the pixels take the street away, and there's only the house
  // you're at; in through its front door, through it and out, pixels, the next
  // house (after the last, the first). `inside`: the tour is in a house, the
  // street is gone. `cut`: between two houses. `room`: the room the camera is in.
  const touring = useIdle(FORCED ? 1000 : IDLE_MS) && (FORCED || !still.matches)
  const [inside, setInside] = useState(false)
  const [room, setRoom] = useState(null)
  const [cut, setCut] = useState(false)
  const [between, setBetween] = useState({ run: 0 }) // { run, from, to }: the transition, and the houses either side of it
  const tour = useRef(null) // { show(index) }: the house behind the pixels
  const now = useRef(null) // the tour goes on when the street grows
  useEffect(() => {
    now.current = { focus, last, walkTo }
  })
  useEffect(() => {
    if (!touring) return
    let timer
    const pass = (from, to) => {
      setBetween((b) => ({ run: b.run + 1, from, to }))
      setCut(true)
    }
    // Behind the pixels: the next house, from the start of the walk.
    tour.current = {
      show: (index) => {
        walk.current.jumps = (walk.current.jumps ?? 0) + 1 // straight there
        now.current.walkTo(houseX(index))
        walk.current.inside = houseX(index)
        setInside(true)
        timer = setTimeout(() => {
          const { focus, last } = now.current
          pass(focus, focus < last ? focus + 1 : 0)
        }, WALK_SECONDS * 1000 + HOLD_MS)
      },
    }
    timer = setTimeout(() => pass(null, now.current.focus), 0)
    return () => {
      clearTimeout(timer)
      tour.current = null
      walk.current.inside = null
      setInside(false)
      setCut(false)
      setBetween({ run: 0 })
    }
  }, [touring])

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
  // In the tour, only the house it's walking through.
  const first = inside ? focus : Math.max(0, focus - IN_SIGHT.before)
  const after = inside ? 0 : IN_SIGHT.after
  return (
    <main className="street" data-touring={touring} data-inside={inside} data-cut={cut}>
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
          <Walker walk={walk} onRoom={setRoom} />
          {!inside && <Ground x={houseX(focus)} />}
          <Reflections />
          {houses.slice(first, focus + after + 1).map((h, i) => (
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
                <StreetHouse house={h} open={inside && first + i === focus} rising={!known.has(h.number) && !still.matches} />
                <Opened />
              </Suspense>
            </Plot>
          ))}
          {!inside && <Plot key="next" x={houseX(houses.length)} empty />}
        </Canvas>
      </div>

      <header className="street__head">
        <p className="eyebrow">agora. at ARCHITECT@WORK</p>
        <h1>The houses you built together</h1>
        <p className="street__tour" aria-hidden={!touring}>
          Touch, scroll or press a key to walk the street yourself
        </p>
      </header>

      {touring && (
        <Between
          run={between.run}
          from={houses[between.from]}
          to={houses[between.to]}
          onCovered={() => tour.current?.show(between.to)}
          onDone={() => setCut(false)}
        />
      )}

      <p className="street__room" data-shown={inside && !!room} aria-hidden="true">
        {room}
      </p>

      <nav className="street__foot" aria-label="Houses">
        <button type="button" className="quiet street__step" disabled={focus === 0} onClick={() => walkTo(houseX(focus - 1))} aria-label="Previous house">
          ←
        </button>
        <a className="street__house" href={`#/${house.number}`}>
          <span className="street__name">House {house.shown}</span>
          <span className="street__meta">
            {dateOf(house.startedAt)}, {timeOf(house.startedAt)}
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
function Walker({ walk, onRoom }) {
  const light = useRef()
  const lamp = useRef()
  const at = useRef(null) // where the camera is
  const jumped = useRef(0)
  // Walking through a house (the tour): how much (0 the street view, 1 the
  // walk), which house, since when, what it's looking at, the room it's in.
  // A jump (a fade to another house) starts the walk there over, at once.
  const tour = useRef({ share: 0, x: 0, since: 0, on: false, look: null, room: null })
  useFrame(({ camera, size, clock }, delta) => {
    const { to, glide = GLIDE, jumps = 0, inside = null } = walk.current
    const cut = jumped.current !== jumps
    const jump = at.current === null || still.matches || cut
    jumped.current = jumps
    at.current = jump ? to : THREE.MathUtils.damp(at.current, to, glide, delta)
    const x = at.current
    const view = viewFrom(x, size.width / size.height)

    const w = tour.current
    const now = clock.elapsedTime
    if (inside === null) w.on = false
    else if (!w.on || w.x !== inside || cut) Object.assign(w, { on: true, x: inside, since: now })
    w.share = jump ? (w.on ? 1 : 0) : THREE.MathUtils.damp(w.share, w.on ? 1 : 0, EASE_IN, delta)
    if (cut) w.look = null
    let fov = LENS.street
    let room = null
    if (w.share > 0.001) {
      const step = walkAt(now - w.since, w.x)
      const k = THREE.MathUtils.smootherstep(w.share, 0, 1)
      view.position = view.position.map((v, i) => v + (step.position[i] - v) * k)
      // what it looks at follows a little behind: no sudden turns
      const target = view.target.map((v, i) => v + (step.target[i] - v) * k)
      w.look = w.look ? w.look.map((v, i) => THREE.MathUtils.damp(v, target[i], 3, delta)) : target
      view.target = w.look
      fov += (LENS.inside - LENS.street) * step.wide * k
      room = w.on ? step.caption : null
    } else w.look = null
    if (room !== w.room) onRoom((w.room = room))
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.position.set(...view.position)
    camera.lookAt(...view.target)
    // a soft light that comes along, so the rooms aren't dark
    lamp.current.position.set(view.position[0], view.position[1] + 0.4, view.position[2])
    lamp.current.intensity = 14 * w.share

    const l = light.current
    l.target.position.set(x - LOT, 0, 0)
    l.target.updateMatrixWorld()
    l.position.set(x - LOT + 18, 30, 12) // from where it shines on the house you visit
  })
  return (
    <>
      <hemisphereLight args={['#ffffff', '#3a3a36', 1.2]} />
      <pointLight ref={lamp} color="#fff3e2" intensity={0} distance={9} decay={1.6} />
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
