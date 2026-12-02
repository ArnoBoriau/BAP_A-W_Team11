// Everything in the model that isn't a surface (stairs, railings, posts;
// furniture is a surface, see config/room.js): always white plaster, never
// filled in and never selectable. One merged mesh per storey, so the pieces
// cost a few draw calls.
// A wall's doors and curtains are scenery too, but drawn with their wall
// (Surface.jsx), so they fold down with it. The tops of a storey's walls
// (WallCore_…) go down too, on the storey in focus, where the walls fold.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVELS, SCENERY, focusLevelOf, visibleIn } from '../config/room'
import { CUT_HEIGHT } from './Surface'
import { createPlasterMaterial } from './plasterMaterial'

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
    <group key={level} visible={visibleIn(level, focusRoomId)}>
      <SceneryParts geometries={parts} />
      {tops.length > 0 && <WallTops geometries={tops} down={level === focusLevelOf(focusRoomId)} />}
    </group>
  ))
}

// A storey's wall tops: at the top of the walls, or down where the folded
// walls end.
function WallTops({ geometries, down }) {
  const ref = useRef()
  const base = useMemo(() => Math.min(...geometries.map((g) => g.boundingBox.min.y)), [geometries])
  useFrame((_, delta) => {
    if (ref.current) ref.current.scale.y = THREE.MathUtils.damp(ref.current.scale.y, down ? CUT_HEIGHT : 1, 8, delta)
  })
  return (
    <group position-y={base}>
      <group ref={ref}>
        <group position-y={-base}>
          <SceneryParts geometries={geometries} />
        </group>
      </group>
    </group>
  )
}

// Some pieces of scenery, merged into one mesh. Pass a stable array.
export function SceneryParts({ geometries }) {
  const merged = useMemo(
    () => (geometries.length ? mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g))) : null),
    [geometries],
  )
  useEffect(() => () => merged?.dispose(), [merged])

  if (!merged) return null
  return <mesh geometry={merged} material={PLASTER} castShadow receiveShadow raycast={() => null} />
}
