// Everything in the model that isn't a surface (furniture, stairs,
// railings…): always the line drawing, quieter than the house itself, never
// filled in and never selectable. One merged mesh and one set of lines per
// storey, so the ~100 pieces cost a few draw calls.
// A wall's windows, doors and curtains are scenery too, but drawn with
// their wall (Surface.jsx), so they fold down with it.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVELS, SCENERY, visibleIn } from '../config/room'
import { LINE_COLOR, createBlueprintMaterial } from './blueprintMaterial'

const EDGE_ANGLE = 30 // degrees: softer bevels don't get a line
const LINE_OPACITY = 0.45

// One look for all scenery, shared (lives as long as the page).
const FACES = createBlueprintMaterial()
const LINES = new THREE.LineBasicMaterial({ color: LINE_COLOR, transparent: true, opacity: LINE_OPACITY, toneMapped: false })

export function Scenery({ geometries, focusRoomId }) {
  const levels = useMemo(
    () =>
      LEVELS.map((level) => ({
        level,
        parts: SCENERY.filter((s) => s.level === level).map((s) => geometries.get(s.name)).filter(Boolean),
      })).filter(({ parts }) => parts.length),
    [geometries],
  )
  return levels.map(({ level, parts }) => (
    <group key={level} visible={visibleIn(level, focusRoomId)}>
      <SceneryParts geometries={parts} />
    </group>
  ))
}

// Some pieces of scenery, merged into one drawing. Pass a stable array.
export function SceneryParts({ geometries }) {
  const drawing = useMemo(() => {
    if (!geometries.length) return null
    const merged = mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g)))
    return { merged, edges: new THREE.EdgesGeometry(merged, EDGE_ANGLE) }
  }, [geometries])

  useEffect(
    () => () => {
      drawing?.merged.dispose()
      drawing?.edges.dispose()
    },
    [drawing],
  )

  if (!drawing) return null
  return (
    <>
      <mesh geometry={drawing.merged} material={FACES} raycast={() => null} />
      <lineSegments geometry={drawing.edges} material={LINES} raycast={() => null} />
    </>
  )
}
