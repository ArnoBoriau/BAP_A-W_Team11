// Everything in the model that isn't a surface (stairs, railings, posts;
// furniture is a surface, see config/room.js): always white plaster, never
// filled in and never selectable. One merged mesh per storey, so the pieces
// cost a few draw calls.
// A wall's doors and curtains are scenery too, but drawn with their wall
// (Surface.jsx), so they fold down with it. The tops of a storey's walls
// (WallCore_…) go down too, on the storey in focus, where the walls fold.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVELS, SCENERY, focusLevelOf, visibleIn } from '../config/room'
import { FOLD_SECONDS } from './Surface'
import { cutaway, delayOf } from './cutaway'
import { CUT_HEIGHT, HIDDEN, clippedPlaster, dropOf, isGone, makeClip, makeFold, stepFold } from './foldMotion'
import { BLOCK, raycastIf } from './pointer'
import { createPlasterMaterial } from './plasterMaterial'
import { markMoving } from './shadows'

// One look for all scenery, shared (lives as long as the page).
const PLASTER = createPlasterMaterial()

export function Scenery({ geometries, focusRoomId }) {
  const levels = useMemo(
    () =>
      LEVELS.map((level) => ({
        level,
        parts: SCENERY.filter((s) => s.level === level && !s.top).map((s) => geometries.get(s.name)).filter(Boolean),
        tops: SCENERY.filter((s) => s.level === level && s.top).map((s) => geometries.get(s.name)).filter(Boolean),
      })).filter(({ parts, tops }) => parts.length || tops.length),
    [geometries],
  )
  return levels.map(({ level, parts, tops }) => (
    <Storey key={level} level={level} parts={parts} tops={tops} focusRoomId={focusRoomId} />
  ))
}

function Storey({ level, parts, tops, focusRoomId }) {
  const visible = visibleIn(level, focusRoomId)
  const ref = useRef()
  const shell = useRef()
  const motion = useRef(null)
  const [held, setHeld] = useState(visible)
  const [was, setWas] = useState(visible)
  // The storey's floor line, and how far it slides to be gone (foldMotion.js).
  const { floorY, travel } = useMemo(() => {
    const all = [...parts, ...tops]
    const floorY = Math.min(...all.map((g) => g.boundingBox.min.y))
    return { floorY, travel: Math.max(0.01, Math.max(...all.map((g) => g.boundingBox.max.y)) - floorY) }
  }, [parts, tops])
  const clip = useMemo(() => makeClip(floorY), [floorY])
  const plaster = useMemo(() => clippedPlaster(clip), [clip])
  if (was !== visible) {
    setWas(visible)
    if (visible || !cutaway.spread) setHeld(visible)
  }
  useEffect(() => {
    if (visible || !cutaway.spread) return
    const timer = setTimeout(() => setHeld(false), (delayOf(level, false, true, 1, true) + FOLD_SECONDS + 0.1) * 1000)
    return () => clearTimeout(timer)
  }, [visible])

  useFrame((_, delta) => {
    const group = ref.current
    if (!group) return
    if (!cutaway.spread) {
      group.position.y = 0
      motion.current = makeFold()
      return
    }
    const m = (motion.current ??= makeFold(visible ? 1 : HIDDEN))
    const target = visible ? 1 : HIDDEN
    let changed = stepFold(m, target, delayOf(level, false, target < 1, 1, target === HIDDEN), delta, true)
    if (changed) group.position.y = -dropOf(m, travel)
    // not drawn while it waits down there for its turn to come back
    const show = (visible || held) && !isGone(m)
    if (shell.current && shell.current.visible !== show) {
      shell.current.visible = show
      changed = true
    }
    if (changed) markMoving()
  })

  return (
    <group ref={shell} visible={visible || held}>
      <group ref={ref}>
        <SceneryParts geometries={parts} solid={visible} material={plaster} />
        {tops.length > 0 && (
          <WallTops level={level} geometries={tops} floorY={floorY} clip={clip} material={plaster} down={!visible || level === focusLevelOf(focusRoomId)} solid={visible} />
        )}
      </group>
    </group>
  )
}

// A storey's wall tops: at the top of the walls, or down where the folded
// walls end. A storey that is hidden keeps them down: they must not stand up
// again while it sinks away. They slide with the same motion as the walls (foldMotion.js).
// Which wall they wait for is up to the walls: they start in the middle.
function WallTops({ level, geometries, floorY, clip, material, down, solid }) {
  const ref = useRef()
  const motion = useRef(makeFold())
  const travel = useMemo(() => Math.max(0.01, Math.max(...geometries.map((g) => g.boundingBox.max.y)) - floorY), [geometries, floorY])
  useFrame((_, delta) => {
    if (!ref.current) return
    const target = down ? CUT_HEIGHT : 1
    const m = motion.current
    if (stepFold(m, target, delayOf(level, true, down, 0.5, false), delta, !!cutaway.spread)) {
      ref.current.position.y = -dropOf(m, travel)
      markMoving()
    }
  })
  return (
    <group ref={ref}>
      <SceneryParts geometries={geometries} solid={solid} material={material} />
    </group>
  )
}

// Some pieces of scenery, merged into one mesh. Pass a stable array.
// solid: shown, so it's in the pointer's way (the stairs go before the floor
// under the stairwell); hidden scenery lets it through (three.js would still
// hit an invisible mesh).
export function SceneryParts({ geometries, solid = true, material = PLASTER }) {
  const merged = useMemo(
    () => (geometries.length ? mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g))) : null),
    [geometries],
  )
  useEffect(() => () => merged?.dispose(), [merged])

  if (!merged) return null
  return <mesh geometry={merged} material={material} castShadow receiveShadow raycast={raycastIf(solid)} {...(solid ? BLOCK : null)} />
}
