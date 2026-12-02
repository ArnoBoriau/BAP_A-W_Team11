// One configurable element of the house: a room's side of a wall, a façade,
// a floor, a window, the roof, a piece (or set) of furniture… drawn from its parts in the designer's model
// (see config/room.js), already in world space (useHouseModel.js).
// A part folds down with its piece of wall in the cutaway (see foldTarget)
// and is hidden with the storeys above the room in focus (visibleIn).
// A new material doesn't snap in: the previous one fades out on top of it.
// A surface that isn't filled in yet (BLANK) is drawn like an architectural
// line drawing (see blueprintMaterial.js): dark faces with light outlines.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { useSurfaceMaterial } from './useSurfaceMaterial'
import { MirrorProbe } from './MirrorProbe'
import { SceneryParts } from './Scenery'
import { LINE_COLOR, LINE_WIDTH, blueprintEdges } from './blueprintMaterial'
import { OUTSIDE_ID, focusLevelOf, visibleIn } from '../config/room'
import { handHover } from '../hands/handTracker'

export const CUT_HEIGHT = 0.12 // fraction of wall height left when cut away
const CUT_THRESHOLD = 0.3 // how far the camera must be "behind" a wall before it folds
const SELECT_COLOR = '#9ec5ff' // agora. light blue: a thin line on the dark stage
const HOVER_COLOR = '#8f8c86'
const FADE_SECONDS = 0.6
const FURNITURE_EDGE_ANGLE = 30 // degrees, as the scenery's (Scenery.jsx)
// The fading copy is drawn over the surface, pulled a hair towards the camera.
const FADE_MATERIAL = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }
const WORLD_UV = [1, 1] // the model's UVs are in metres (see useHouseModel)

const toCamera = new THREE.Vector3()

// How tall a wall stands (1) or folds down (CUT_HEIGHT), on the storey of
// the room in focus (elsewhere it stands). A part faces one way (fold.normal):
//   a wall of the room in focus folds when the camera is behind it (outside
//     the room), so the camera looks in over it;
//   a façade folds when the camera is in front of it (outside), and so does
//     another room's wall on the outside of the house (fold.outer), so the
//     two faces of an outer wall go down together;
//   another room's inside wall folds, so the room in focus stands out.
function foldTarget(fold, level, focusRoomId, camera) {
  if (level !== focusLevelOf(focusRoomId)) return 1
  toCamera.set(camera.position.x - fold.centre[0], 0, camera.position.z - fold.centre[1]).normalize()
  const facing = toCamera.x * fold.normal[0] + toCamera.z * fold.normal[1]
  if (fold.owner === focusRoomId) return facing < -CUT_THRESHOLD ? CUT_HEIGHT : 1
  if (fold.owner === OUTSIDE_ID) return facing > CUT_THRESHOLD ? CUT_HEIGHT : 1
  if (!fold.outer) return CUT_HEIGHT
  return facing < -CUT_THRESHOLD ? CUT_HEIGHT : 1
}

export function Surface({ surface, parts, definition, selected, onSelect, focusRoomId }) {
  const material = useSurfaceMaterial(definition, WORLD_UV)

  // Its outline: the line drawing while it's blank, the hover and selection
  // line once it's filled in.
  const blank = !!definition.blank
  const angle = surface.kind === 'furniture' ? FURNITURE_EDGE_ANGLE : undefined
  const outlines = useMemo(() => parts.map((p) => blueprintEdges(p.geometry, { angle })), [parts, angle])

  // When the material changes, keep the old one around just long enough to fade it out.
  const [shown, setShown] = useState(definition)
  const [outgoing, setOutgoing] = useState(null) // { id, definition }
  if (shown !== definition) {
    setShown(definition)
    setOutgoing({ id: (outgoing?.id ?? 0) + 1, definition: shown })
  }

  const visible = parts.map((p) => visibleIn(p.level, focusRoomId))
  const anyVisible = visible.some(Boolean)

  const [hovered, setHovered] = useState(false)
  // The hand cursor points at this surface (scene/HandControls.jsx).
  const handHovered = useSyncExternalStore(handHover.subscribe, () => handHover.id === surface.id)

  // No onSelect = can't place here (not this player's turn, another room, or
  // the material doesn't fit this surface): the surface is inert.
  const selectable = anyVisible && onSelect
  const handlers = selectable
    ? {
        onClick: (e) => {
          if (e.delta > 4) return // was an orbit drag, not a click
          e.stopPropagation()
          setHovered(false)
          onSelect(surface.id)
        },
        onPointerOver: (e) => {
          e.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        },
        onPointerOut: () => {
          setHovered(false)
          document.body.style.cursor = ''
        },
      }
    : null

  // Drop a stale hover when the surfaces become inert mid-hover.
  useEffect(() => {
    if (!selectable) document.body.style.cursor = ''
  }, [selectable])

  const highlight = selected || ((hovered || handHovered) && selectable)
  const [lineColor, lineWidth] = selected ? [SELECT_COLOR, 2.5] : highlight ? [HOVER_COLOR, 1] : [LINE_COLOR, LINE_WIDTH]

  // A mirror reflects the house around it (MirrorProbe), captured just in
  // front of its first part.
  const mirror = !!definition.row?.params?.mirror
  const firstRef = useRef()
  const probe = mirror && anyVisible && (
    <MirrorProbe material={material} hide={firstRef} position={probePosition(surface, parts[0])} />
  )

  return (
    <group>
      {parts.map((part, i) => (
        <Part
          key={i}
          groupRef={i === 0 ? firstRef : undefined}
          part={part}
          visible={visible[i]}
          focusRoomId={focusRoomId}
          material={material}
          castShadow={definition.castShadow !== false}
          userData={selectable && visible[i] ? { surfaceId: surface.id } : {}} // what the hand can pick (HandControls)
          handlers={visible[i] ? handlers : null}
          outline={(blank || highlight) && outlines[i]}
          lineColor={lineColor}
          lineWidth={lineWidth}
          outgoing={outgoing}
          onFaded={() => setOutgoing(null)}
        />
      ))}
      {probe}
    </group>
  )
}

// One part: its mesh, its outline, the fading old material, and the scenery
// that goes with it, all folding together.
function Part({ groupRef, part, visible, focusRoomId, material, castShadow, userData, handlers, outline, lineColor, lineWidth, outgoing, onFaded }) {
  const { geometry, fold, level, attached } = part
  const base = fold?.base ?? 0
  const foldRef = useRef()

  useFrame(({ camera }, delta) => {
    if (!fold || !foldRef.current) return
    const target = foldTarget(fold, level, focusRoomId, camera)
    foldRef.current.scale.y = THREE.MathUtils.damp(foldRef.current.scale.y, target, 8, delta)
  })

  return (
    <group ref={groupRef} visible={visible}>
      <group position-y={base}>
        <group ref={foldRef}>
          <group position-y={-base}>
            <mesh
              geometry={geometry}
              material={material}
              castShadow={castShadow}
              receiveShadow
              userData={userData}
              raycast={visible ? undefined : () => null}
              {...handlers}
            />
            {outline && outline.length > 0 && (
              <Line points={outline} segments color={lineColor} lineWidth={lineWidth} raycast={() => null} />
            )}
            {outgoing && <FadeOut key={outgoing.id} definition={outgoing.definition} geometry={geometry} onDone={onFaded} />}
            <SceneryParts geometries={attached} />
          </group>
        </group>
      </group>
    </group>
  )
}

// Just in front of a part: inside its room for a wall's side (outside for a
// façade), above a floor.
function probePosition(surface, part) {
  const box = part.geometry.boundingBox
  const centre = box.getCenter(new THREE.Vector3())
  if (surface.kind === 'floor') return [centre.x, box.max.y + 0.05, centre.z]
  // a room's wall on its north side faces south, into the room; a façade faces its own side
  const facing = { North: [0, 1], South: [0, -1], East: [-1, 0], West: [1, 0] }[surface.side] ?? [0, 0]
  const sign = surface.facade ? -1 : 1
  return [centre.x + facing[0] * 0.3 * sign, centre.y, centre.z + facing[1] * 0.3 * sign]
}

// The previous material, drawn over the part and faded to nothing.
function FadeOut({ definition, geometry, onDone }) {
  const material = useSurfaceMaterial(definition, WORLD_UV, FADE_MATERIAL)
  const meshRef = useRef()
  const progress = useRef(0)

  useFrame((_, delta) => {
    if (progress.current >= 1 || !meshRef.current) return
    progress.current = Math.min(1, progress.current + delta / FADE_SECONDS)
    const fading = meshRef.current.material
    fading.opacity = (fading.userData.baseOpacity ?? 1) * (1 - THREE.MathUtils.smoothstep(progress.current, 0, 1))
    if (progress.current >= 1) onDone()
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} receiveShadow raycast={() => null} />
}
