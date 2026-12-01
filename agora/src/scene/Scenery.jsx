// Everything in the model that isn't a surface (furniture, windows, doors,
// stairs, railings…): always the line drawing, quieter than the house
// itself, never filled in and never selectable. One merged mesh and one set
// of lines per storey, so the ~100 pieces cost a few draw calls.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVELS, SCENERY, visibleIn } from '../config/room'
import { LINE_COLOR, createBlueprintMaterial } from './blueprintMaterial'

const EDGE_ANGLE = 30 // degrees: softer bevels don't get a line
const LINE_OPACITY = 0.45

export function Scenery({ geometries, focusRoomId }) {
  const levels = useMemo(() => {
    const faces = createBlueprintMaterial()
    const lines = new THREE.LineBasicMaterial({ color: LINE_COLOR, transparent: true, opacity: LINE_OPACITY, toneMapped: false })
    return LEVELS.map((level) => {
      const parts = SCENERY.filter((s) => s.level === level).map((s) => geometries.get(s.name)).filter(Boolean)
      if (!parts.length) return null
      const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
      const edges = new THREE.EdgesGeometry(merged, EDGE_ANGLE)
      return { level, merged, edges, faces, lines }
    }).filter(Boolean)
  }, [geometries])

  useEffect(
    () => () =>
      levels.forEach(({ merged, edges, faces, lines }) => {
        merged.dispose()
        edges.dispose()
        faces.dispose()
        lines.dispose()
      }),
    [levels],
  )

  return levels.map(({ level, merged, edges, faces, lines }) => (
    <group key={level} visible={visibleIn(level, focusRoomId)}>
      <mesh geometry={merged} material={faces} raycast={() => null} />
      <lineSegments geometry={edges} material={lines} raycast={() => null} />
    </group>
  ))
}
