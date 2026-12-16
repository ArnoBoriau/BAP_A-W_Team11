// One configurable element of the house: a room's side of a wall, a façade,
// a floor, a window, the roof, a piece (or set) of furniture… drawn from its parts in the designer's model
// (see config/room.js), already in world space (useHouseModel.js).
// A part folds down with its piece of wall in the cutaway (see foldTarget)
// and is hidden with the storeys above the room in focus (visibleIn).
// A new material doesn't snap in: the previous one fades out on top of it.
// A surface that isn't filled in yet (BLANK) is white plaster (see
// plasterMaterial.js). Only the part you point at or picked gets an outline.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { useSurfaceMaterial } from './useSurfaceMaterial'
import { MirrorProbe } from './MirrorProbe'
import { markMoving } from './shadows'
import { SceneryParts } from './Scenery'
import { Doors, isLeaf } from './Doors'
import { outlineEdges } from './plasterMaterial'
import { BLOCK, raycastIf } from './pointer'
import { FOOTPRINT, OUTSIDE_ID, focusLevelOf, visibleIn } from '../config/room'
import { cutaway, delayOf } from './cutaway'
import { CUT_HEIGHT, HIDDEN, clippedPlaster, dropOf, isGone, makeClip, makeFold, stepFold } from './foldMotion'
import { handHover } from '../hands/handTracker'

export { CUT_HEIGHT, HIDDEN }
const CUT_THRESHOLD = 0.3 // how far the camera must be "behind" a wall before it folds
const UNFOLD_THRESHOLD = 0.1 // …and how far back it must turn before the wall stands up again (so a camera hovering at the edge doesn't make it flap)
const SELECT_COLOR = '#0072b6' // agora. blue: reads on the white plaster and on the dark stage
const HOVER_COLOR = '#6f6c66'
const FADE_SECONDS = 0.6
export const FOLD_SECONDS = 1.3 // the longest a fold takes to settle (foldMotion.js), for hiding what has gone down
const HINT_COLOR = '#0072b6' // agora. blue
const HINT_STRENGTH = 0.6 // emissive at the top of a pulse
const HINT_SECONDS = 1.8 // one pulse
const FURNITURE_EDGE_ANGLE = 30 // degrees: rounded furniture gets fewer lines
// The fading copy is drawn over the surface, pulled a hair towards the camera.
const FADE_MATERIAL = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }
const WORLD_UV = [1, 1] // the model's UVs are in metres (see useHouseModel)

const toCamera = new THREE.Vector3()

// How tall a wall stands (1) or folds down (CUT_HEIGHT), on the storey of
// the room in focus (elsewhere it stands). A part faces one way (fold.normal):
//   a wall of the room in focus folds when the camera looks from behind it,
//     so the camera looks in over it;
//   a façade folds when the camera looks from in front of it, and so does
//     another room's wall on the outside of the house (fold.outer), so the
//     two faces of an outer wall go down together;
//   another room's inside wall folds, so the room in focus stands out.
// "Looks from": the direction the camera looks in, not where it stands. So
// zooming changes nothing: a camera zoomed in close (even inside the house)
// gets the same cutaway as one far out, for the same angle.
function foldTarget(fold, level, focusRoomId, camera, folded = false) {
  if (level !== focusLevelOf(focusRoomId)) return 1
  // Towards the camera = against the way it looks, flat on the floor.
  camera.getWorldDirection(toCamera).negate().setY(0).normalize()
  const facing = toCamera.x * fold.normal[0] + toCamera.z * fold.normal[1]
  const limit = folded ? UNFOLD_THRESHOLD : CUT_THRESHOLD
  if (fold.owner === focusRoomId) return facing < -limit ? CUT_HEIGHT : 1
  if (fold.owner === OUTSIDE_ID) return facing > limit ? CUT_HEIGHT : 1
  if (!fold.outer) return CUT_HEIGHT
  return facing < -limit ? CUT_HEIGHT : 1
}

export function Surface({ surface, parts, definition, selected, onSelect, focusRoomId, hint = false }) {
  // Where the surface's floor line is: what slides below it is cut off (foldMotion.js).
  const floorY = useMemo(() => {
    const lowest = Math.min(...parts.map((p) => Math.min(p.geometry.boundingBox.min.y, p.fold?.base ?? Infinity)))
    return Number.isFinite(lowest) ? lowest : 0
  }, [parts])
  const clip = useMemo(() => makeClip(floorY), [floorY])
  const material = useSurfaceMaterial(definition, WORLD_UV, undefined, clip)

  // A hint (nothing picked for a while, see App.jsx): the empty parts glow
  // softly in agora. blue, all in step, so the missing ones are easy to find.
  const glowing = useRef(null)
  useEffect(() => {
    glowing.current = material
  }, [material])
  useFrame(({ clock }) => {
    const m = glowing.current
    if (!m?.emissive) return
    if (!hint) {
      if (m.emissiveIntensity !== 0) m.emissiveIntensity = 0
      return
    }
    m.emissive.set(HINT_COLOR)
    m.emissiveIntensity = HINT_STRENGTH * (0.5 - 0.5 * Math.cos((clock.elapsedTime * 2 * Math.PI) / HINT_SECONDS))
  })

  // Its outline: only while you point at it or picked it.
  const angle = surface.kind === 'furniture' ? FURNITURE_EDGE_ANGLE : undefined
  const outlines = useMemo(() => parts.map((p) => outlineEdges(p.geometry, { angle })), [parts, angle])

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
  // the material doesn't fit this surface): the surface picks nothing, but
  // still stops the pointer (BLOCK).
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
    : BLOCK

  // Drop a stale hover when the surfaces become inert mid-hover.
  useEffect(() => {
    if (!selectable) document.body.style.cursor = ''
  }, [selectable])

  const highlight = selected || ((hovered || handHovered) && selectable)
  const [lineColor, lineWidth] = selected ? [SELECT_COLOR, 2.5] : [HOVER_COLOR, 1.5]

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
          floorY={floorY}
          clip={clip}
          visible={visible[i]}
          focusRoomId={focusRoomId}
          material={material}
          castShadow={definition.castShadow !== false}
          userData={selectable && visible[i] ? { surfaceId: surface.id } : {}} // what the hand can pick (HandControls)
          handlers={visible[i] ? handlers : null}
          outline={highlight && outlines[i]}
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
function Part({ groupRef, part, floorY, clip, visible, focusRoomId, material, castShadow, userData, handlers, outline, lineColor, lineWidth, outgoing, onFaded }) {
  const { geometry, fold, level, attached, attachedNames } = part
  const { rest, leaves } = useMemo(() => {
    const rest = []
    const leaves = []
    attached.forEach((g, i) => (isLeaf(attachedNames[i]) ? leaves.push({ name: attachedNames[i], geometry: g }) : rest.push(g)))
    return { rest, leaves }
  }, [attached, attachedNames])
  // From the floor line to the top of the part and what hangs on it: how far it slides to be gone.
  const travel = useMemo(() => Math.max(0.01, Math.max(geometry.boundingBox.max.y, ...attached.map((g) => g.boundingBox.max.y)) - floorY), [geometry, attached, floorY])
  const plaster = useMemo(() => clippedPlaster(clip), [clip])
  const foldRef = useRef()
  const motion = useRef(null)
  const shell = useRef()
  const setShell = useCallback(
    (node) => {
      shell.current = node
      if (groupRef) groupRef.current = node
    },
    [groupRef],
  )
  const decided = useRef({ focus: null, target: 1 })
  const [held, setHeld] = useState(visible)
  const [was, setWas] = useState(visible)
  if (was !== visible) {
    setWas(visible)
    if (visible || !cutaway.spread) setHeld(visible)
  }
  useEffect(() => {
    if (visible || !cutaway.spread) return
    const timer = setTimeout(() => setHeld(false), (delayOf(level, !!fold, true, 1, true) + FOLD_SECONDS + 0.1) * 1000)
    return () => clearTimeout(timer)
  }, [visible])
  const order = useMemo(() => {
    const centre = geometry.boundingBox.getCenter(new THREE.Vector3())
    const right = FOOTPRINT.centre[0] + FOOTPRINT.width / 2
    return Math.min(1, Math.max(0, (right - centre.x) / FOOTPRINT.width))
  }, [geometry])

  useFrame(({ camera }, delta) => {
    if (!foldRef.current || (!fold && !cutaway.spread)) return
    let target = HIDDEN
    if (visible || !cutaway.spread) {
      const d = decided.current
      if (cutaway.latch && d.focus !== focusRoomId) {
        d.focus = focusRoomId
        d.target = !fold ? 1 : level === focusLevelOf(focusRoomId) ? CUT_HEIGHT : foldTarget(fold, level, focusRoomId, camera, motion.current?.target === CUT_HEIGHT)
      }
      target = cutaway.latch ? d.target : fold ? foldTarget(fold, level, focusRoomId, camera, motion.current?.target === CUT_HEIGHT) : 1
    }
    // A piece that is hidden when it first appears starts hidden, it doesn't slide down first.
    const m = (motion.current ??= makeFold(visible || !cutaway.spread ? 1 : HIDDEN))
    const delay = delayOf(level, !!fold, target < 1, order, target === HIDDEN)
    let changed = stepFold(m, target, delay, delta, !!cutaway.spread)
    if (changed) foldRef.current.position.y = -dropOf(m, travel)
    // In the hallway a piece is only drawn from when it starts to come back
    // until it has gone down, not while it waits down there for its turn.
    if (cutaway.spread && shell.current) {
      const show = (visible || held) && !isGone(m)
      if (shell.current.visible !== show) {
        shell.current.visible = show
        changed = true
      }
    }
    if (changed) markMoving() // it folds: so do its shadows
  })

  return (
    <group
      ref={setShell}
      visible={visible || held}
    >
      <group ref={foldRef}>
        <mesh
          geometry={geometry}
          material={material}
          castShadow={castShadow}
          receiveShadow
          userData={userData}
          raycast={raycastIf(visible)}
          {...handlers}
        />
        {outline && outline.length > 0 && (
          <Line points={outline} segments color={lineColor} lineWidth={lineWidth} clippingPlanes={clip} raycast={() => null} />
        )}
        {outgoing && <FadeOut key={outgoing.id} definition={outgoing.definition} geometry={geometry} clip={clip} onDone={onFaded} />}
        <SceneryParts geometries={rest} solid={visible} material={plaster} />
        {leaves.length > 0 && <Doors pieces={leaves} material={plaster} />}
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
function FadeOut({ definition, geometry, clip, onDone }) {
  const material = useSurfaceMaterial(definition, WORLD_UV, FADE_MATERIAL, clip)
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
