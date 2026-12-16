// Everything in the model that isn't a surface (stairs, railings, posts;
// furniture is a surface, see config/room.js): always white plaster, never
// filled in and never selectable. One merged mesh per storey, so the pieces
// cost a few draw calls.
// A wall's doors and curtains are scenery too, but drawn with their wall
// (Surface.jsx), so they fold down with it. The tops of a storey's walls
// (WallCore_…) go down too, on the storey in focus, where the walls fold.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVELS, SCENERY, focusLevelOf, visibleIn } from '../config/room'
import { CUT_HEIGHT, FOLD_SECONDS, HIDDEN } from './Surface'
import { DECK, cutaway, delayOf } from './cutaway'
import { BLOCK, raycastIf } from './pointer'
import { createPlasterMaterial } from './plasterMaterial'
import { MOVED, markMoving } from './shadows'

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
  const tween = useRef({ target: 1, from: 1, t: 1, left: 0 })
  const [held, setHeld] = useState(visible)
  const [was, setWas] = useState(visible)
  const base = useMemo(() => (level === 'roof' || level === 'upper' ? DECK : Math.min(...[...parts, ...tops].map((g) => g.boundingBox.min.y))), [level, parts, tops])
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
      group.scale.y = 1
      return
    }
    const t = tween.current
    const target = visible ? 1 : HIDDEN
    if (target !== t.target) {
      t.target = target
      t.from = group.scale.y
      t.t = 0
      t.left = delayOf(level, false, target < 1, 1, target === HIDDEN)
    }
    if (t.left > 0) {
      t.left -= delta
      return
    }
    if (t.t >= 1) return
    t.t = Math.min(1, t.t + delta / FOLD_SECONDS)
    group.scale.y = t.from + (target - t.from) * THREE.MathUtils.smootherstep(t.t, 0, 1)
    markMoving()
  })

  return (
    <group visible={visible || held}>
      <group position-y={base}>
        <group ref={ref}>
          <group position-y={-base}>
            <SceneryParts geometries={parts} solid={visible} />
            {tops.length > 0 && <WallTops geometries={tops} down={level === focusLevelOf(focusRoomId)} solid={visible} />}
          </group>
        </group>
      </group>
    </group>
  )
}

// A storey's wall tops: at the top of the walls, or down where the folded
// walls end.
function WallTops({ geometries, down, solid }) {
  const ref = useRef()
  const base = useMemo(() => Math.min(...geometries.map((g) => g.boundingBox.min.y)), [geometries])
  useFrame((_, delta) => {
    if (!ref.current) return
    const before = ref.current.scale.y
    ref.current.scale.y = THREE.MathUtils.damp(before, down ? CUT_HEIGHT : 1, 8, delta)
    if (Math.abs(ref.current.scale.y - before) > MOVED) markMoving()
  })
  return (
    <group position-y={base}>
      <group ref={ref}>
        <group position-y={-base}>
          <SceneryParts geometries={geometries} solid={solid} />
        </group>
      </group>
    </group>
  )
}

// Some pieces of scenery, merged into one mesh. Pass a stable array.
// solid: shown, so it's in the pointer's way (the stairs go before the floor
// under the stairwell); hidden scenery lets it through (three.js would still
// hit an invisible mesh).
export function SceneryParts({ geometries, solid = true }) {
  const merged = useMemo(
    () => (geometries.length ? mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g))) : null),
    [geometries],
  )
  useEffect(() => () => merged?.dispose(), [merged])

  if (!merged) return null
  return <mesh geometry={merged} material={PLASTER} castShadow receiveShadow raycast={raycastIf(solid)} {...(solid ? BLOCK : null)} />
}
