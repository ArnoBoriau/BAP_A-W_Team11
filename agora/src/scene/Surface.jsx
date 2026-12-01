// One configurable element of the house: a wall, a floor, a window, the roof… drawn
// from its meshes in the designer's model (see config/room.js), already in
// world space (useHouseModel.js).
// Walls of the storey in focus that face the camera fold down to a low stub
// ("dollhouse" cutaway), so the inside stays visible from every angle. A
// wall's windows, doors and curtains (`attached`, drawn as scenery) fold
// down with it. With
// the outside in focus (or nothing) nothing folds: the house is shown closed.
// Storeys above the one in focus are hidden (visibleIn in room.js).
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
import { OUTSIDE_ID } from '../config/room'
import { handHover } from '../hands/handTracker'

const CUT_HEIGHT = 0.12 // fraction of wall height left when cut away
const CUT_THRESHOLD = 0.3 // how far the camera must be "behind" a wall before it folds
const SELECT_COLOR = '#9ec5ff' // agora. light blue: a thin line on the dark stage
const HOVER_COLOR = '#8f8c86'
const FADE_SECONDS = 0.6
// The fading copy is drawn over the surface, pulled a hair towards the camera.
const FADE_MATERIAL = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }
const WORLD_UV = [1, 1] // the model's UVs are in metres (see useHouseModel)

const toCamera = new THREE.Vector3()
const NONE = []

export function Surface({ surface, geometries, attached = NONE, definition, visible = true, selected, onSelect, focusRoomId }) {
  const { box } = surface
  const material = useSurfaceMaterial(definition, WORLD_UV)

  // Its outline: the line drawing while it's blank, the hover and selection
  // line once it's filled in. A wall with openings cut out brings its own
  // (see useHouseModel.js).
  const blank = !!definition.blank
  const outlines = useMemo(() => geometries.map((g) => g.userData.outline ?? blueprintEdges(g)), [geometries])

  // When the material changes, keep the old one around just long enough to fade it out.
  const [shown, setShown] = useState(definition)
  const [outgoing, setOutgoing] = useState(null) // { id, definition }
  if (shown !== definition) {
    setShown(definition)
    setOutgoing({ id: (outgoing?.id ?? 0) + 1, definition: shown })
  }
  const fade = outgoing && (
    <FadeOut key={outgoing.id} definition={outgoing.definition} geometries={geometries} onDone={() => setOutgoing(null)} />
  )

  // Walls fold towards their foot (and a window with its wall): the meshes
  // hang from a group at the base.
  const { fold } = surface
  const base = fold?.base ?? box.min[1]
  const foldRef = useRef()

  // A mirror reflects the house around it (MirrorProbe), captured just in
  // front of its face: inside a wall, above a floor.
  const mirror = !!definition.row?.params?.mirror
  const centre = box.min.map((v, i) => (v + box.max[i]) / 2)
  const probePosition = fold
    ? [centre[0] - fold.outward[0] * 0.3, centre[1], centre[2] - fold.outward[1] * 0.3]
    : [centre[0], box.max[1] + 0.05, centre[2]]
  const probe = mirror && visible && <MirrorProbe material={material} hide={foldRef} position={probePosition} />

  const [hovered, setHovered] = useState(false)
  // The hand cursor points at this part (scene/HandControls.jsx).
  const handHovered = useSyncExternalStore(handHover.subscribe, () => handHover.id === surface.id)

  useFrame(({ camera }, delta) => {
    if (!fold || !foldRef.current) return
    const [ox, oz] = fold.outward
    toCamera.set(camera.position.x - fold.centre[0], 0, camera.position.z - fold.centre[1]).normalize()
    const facesCamera = toCamera.x * ox + toCamera.z * oz > CUT_THRESHOLD
    const inFocus = surface.roomId === focusRoomId && focusRoomId !== OUTSIDE_ID
    const target = inFocus && facesCamera ? CUT_HEIGHT : 1
    foldRef.current.scale.y = THREE.MathUtils.damp(foldRef.current.scale.y, target, 8, delta)
  })

  // No onSelect = can't place here (not this player's turn, another storey, or
  // the material doesn't fit this surface): the surface is inert.
  const selectable = visible && onSelect
  const handlers = selectable && {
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

  // Drop a stale hover when the surfaces become inert mid-hover.
  useEffect(() => {
    if (!selectable) document.body.style.cursor = ''
  }, [selectable])

  const highlight = selected || ((hovered || handHovered) && selectable)
  const [lineColor, lineWidth] = selected
    ? [SELECT_COLOR, 2.5]
    : highlight
      ? [HOVER_COLOR, 1]
      : [LINE_COLOR, LINE_WIDTH]
  const lines =
    (blank || highlight) &&
    outlines.map((points, i) => (
      <Line key={`line-${i}`} points={points} segments color={lineColor} lineWidth={lineWidth} raycast={() => null} />
    ))
  const meshes = geometries.map((geometry, i) => (
    <mesh
      key={i}
      geometry={geometry}
      material={material}
      castShadow={definition.castShadow !== false}
      receiveShadow
      userData={selectable ? { surfaceId: surface.id } : {}} // what the hand can pick (HandControls)
      raycast={visible ? undefined : () => null}
      {...handlers}
    />
  ))

  return (
    <group visible={visible}>
      <group position-y={base}>
        <group ref={foldRef}>
          <group position-y={-base}>
            {meshes}
            {lines}
            {fade}
            <SceneryParts geometries={attached} />
          </group>
        </group>
      </group>
      {probe}
    </group>
  )
}

// The previous material, drawn over the surface and faded to nothing.
function FadeOut({ definition, geometries, onDone }) {
  const material = useSurfaceMaterial(definition, WORLD_UV, FADE_MATERIAL)
  const groupRef = useRef()
  const progress = useRef(0)

  useFrame((_, delta) => {
    if (progress.current >= 1 || !groupRef.current) return
    progress.current = Math.min(1, progress.current + delta / FADE_SECONDS)
    const opacity = 1 - THREE.MathUtils.smoothstep(progress.current, 0, 1)
    groupRef.current.children.forEach((mesh) => {
      mesh.material.opacity = (mesh.material.userData.baseOpacity ?? 1) * opacity
    })
    if (progress.current >= 1) onDone()
  })

  return (
    <group ref={groupRef}>
      {geometries.map((geometry, i) => (
        <mesh key={i} geometry={geometry} material={material} receiveShadow raycast={() => null} />
      ))}
    </group>
  )
}
