// A house on the street: looks the same as the one you visit
// (house/scene/Room.jsx), but there are many, so it's drawn in fewer pieces: one
// mesh per material for the building. Furniture is most of the model, so every
// house shares that. Nothing folds and nothing is picked.
//   step   given: the house after that many moves, being built again (the tour
//          on the street). Then one mesh per surface, shared by every house,
//          so a move only swaps a material.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { houseAt } from '../data/houses'
import { materialOf } from '../house/config/materials'
import { SCENERY, SURFACES } from '../house/config/room'
import { createPlasterMaterial } from '../house/scene/plasterMaterial'
import { useHouseModel } from '../house/scene/useHouseModel'
import { getPatternTexture } from '../house/textures/patterns'

// Doors, curtains, stairs, railings. (By name: the model has more in it than the house.)
const SCENERY_NAMES = new Set([...SCENERY.map((s) => s.name), ...SURFACES.flatMap((s) => s.parts.flatMap((p) => p.attached))])
const PLASTER = createPlasterMaterial()
const MIRROR_WAIT = 30 // frames, for the house around it and the light to be there
const BURIED = -9 // metres: a new house starts below the ground
const risen = new Set() // the numbers that did: only once, not every time you walk past
const RISE = 1.1 // higher = it rises faster

export function StreetHouse({ house, rising, step, ...groupProps }) {
  const model = useHouseModel()
  const scenery = sceneryOf(model)
  const meshes = useMemo(() => build(house, model), [house, model])
  useEffect(() => () => meshes.forEach((m) => m.own && m.geometry.dispose()), [meshes])
  const replay = useMemo(() => (step == null ? null : piecesAt(house, model, step)), [house, model, step])

  // A new house comes up out of the ground.
  const ref = useRef()
  const settled = useRef(false)
  const y = useRef(rising && !risen.has(house.number) ? BURIED : 0)
  useEffect(() => {
    risen.add(house.number)
  }, [house.number])
  useFrame((_, delta) => {
    y.current = y.current > -0.01 ? 0 : THREE.MathUtils.damp(y.current, 0, RISE, Math.min(delta, 0.05))
    ref.current.position.y = y.current
    settled.current = y.current === 0
  })

  // dispose={null}: the materials and the scenery are shared with the other houses
  return (
    <group {...groupProps} dispose={null}>
      <group ref={ref}>
        {(replay ?? meshes).map(({ id, definition, geometry, mirror }) =>
          mirror ? (
            <Mirror key={`${id}-${definition.id}`} definition={definition} geometry={geometry} surface={mirror} settled={settled} />
          ) : (
            <mesh key={id} geometry={geometry} material={materialFor(definition)} castShadow={definition.castShadow !== false} receiveShadow />
          ),
        )}
        <mesh geometry={scenery} material={PLASTER} castShadow receiveShadow />
      </group>
    </group>
  )
}

const merge = (geometries) => mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g)))

const isMirror = (definition) => !!definition.row?.params?.mirror

function build(house, model) {
  const { config, glazing } = houseAt(house, house.moves.length)
  const meshes = []
  const byMaterial = new Map()
  for (const surface of SURFACES) {
    const definition = materialOf(glazing[surface.id] ?? config[surface.id])
    if (isMirror(definition) || surface.kind === 'furniture') {
      meshes.push({ id: surface.id, definition, geometry: geometryOf(model, surface), mirror: isMirror(definition) ? surface : null })
    } else {
      if (!byMaterial.has(definition)) byMaterial.set(definition, [])
      byMaterial.get(definition).push(...geometriesOf(model, surface))
    }
  }
  for (const [definition, geometries] of byMaterial) {
    if (geometries.length) meshes.push({ id: `all-${definition.id}`, definition, geometry: merge(geometries), own: true })
  }
  return meshes
}

// The house after `step` moves, a mesh per surface. A mirror is only shiny
// here: it reflects once the house is finished again.
function piecesAt(house, model, step) {
  const { config, glazing } = houseAt(house, step)
  return SURFACES.filter((surface) => geometriesOf(model, surface).length).map((surface) => ({
    id: surface.id,
    definition: materialOf(glazing[surface.id] ?? config[surface.id]),
    geometry: geometryOf(model, surface),
  }))
}

const geometriesOf = (model, surface) => surface.parts.filter((p) => model.has(p.mesh)).map((p) => model.get(p.mesh))

// One surface, shared by every house.
const surfaces = new WeakMap()
function geometryOf(model, surface) {
  if (!surfaces.has(model)) surfaces.set(model, new Map())
  const cache = surfaces.get(model)
  if (!cache.has(surface.id)) cache.set(surface.id, merge(geometriesOf(model, surface)))
  return cache.get(surface.id)
}

// A mirror reflects the house around it, as in house/scene/MirrorProbe.jsx, but
// captured once: the houses here stand still.
function Mirror({ definition, geometry, surface, settled }) {
  const ref = useRef()
  const material = useMemo(() => createMaterial(definition), [definition])
  const target = useMemo(() => new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), [])
  const probe = useMemo(() => new THREE.CubeCamera(0.05, 60, target), [target])
  const wait = useRef(MIRROR_WAIT)
  useEffect(
    () => () => {
      target.dispose()
      material.map?.dispose()
      material.dispose()
    },
    [target, material],
  )
  useFrame(({ gl, scene }) => {
    if (wait.current < 0 || !settled.current || wait.current-- > 0) return
    const { background } = scene
    ref.current.visible = false
    scene.background = scene.environment ?? background // not the night: a mirror of that is black
    probe.update(gl, scene)
    scene.background = background
    ref.current.visible = true
    const shown = ref.current.material
    Object.assign(shown, { envMap: target.texture, envMapIntensity: 1, needsUpdate: true })
  })
  return (
    <>
      <mesh ref={ref} geometry={geometry} material={material} castShadow receiveShadow />
      <primitive object={probe} position={inFrontOf(surface, geometry)} />
    </>
  )
}

function inFrontOf(surface, geometry) {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const centre = box.getCenter(new THREE.Vector3())
  if (surface.kind === 'floor') return [centre.x, box.max.y + 0.05, centre.z]
  const [dx, dz] = { North: [0, 1], South: [0, -1], East: [-1, 0], West: [1, 0] }[surface.side] ?? [0, 0]
  const sign = surface.facade ? -0.3 : 0.3
  return [centre.x + dx * sign, centre.y, centre.z + dz * sign]
}

// The same in every house.
const sceneries = new WeakMap()
function sceneryOf(model) {
  if (!sceneries.has(model)) {
    sceneries.set(model, merge([...SCENERY_NAMES].filter((name) => model.has(name)).map((name) => model.get(name))))
  }
  return sceneries.get(model)
}

const materials = new Map()
function materialFor(definition) {
  if (definition.blank) return PLASTER
  if (!materials.has(definition.id)) materials.set(definition.id, createMaterial(definition))
  return materials.get(definition.id)
}

// As house/scene/useSurfaceMaterial.js.
function createMaterial(definition) {
  const { physical, pattern, tileSize, bump } = definition
  const props = { envMapIntensity: 0.9, ...definition.props }
  const material = new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(props)
  if (pattern) {
    const texture = getPatternTexture(definition).clone()
    texture.repeat.set(1 / tileSize, 1 / tileSize)
    texture.needsUpdate = true
    material.map = texture
    if (bump) Object.assign(material, { bumpMap: texture, bumpScale: bump })
  }
  return material
}
