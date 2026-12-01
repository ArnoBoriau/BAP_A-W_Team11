// The designer's house (config/room.js), loaded once: every mesh of the model
// (plus a pane in each window, which the model doesn't have)
// as a geometry in world space (moved onto the origin with MODEL_OFFSET),
// by its name. The model's own materials and UVs are dropped: a surface gets
// its material from the game, and texture coordinates in metres, projected
// from the side each face looks to (like the generated walls had), so a
// material's texture has the same real-world size everywhere.

// Walls get their window and door openings cut out here (OPENINGS in
// config/room.js): in the model most windows stand in solid wall.

import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { MODEL_OFFSET, MODEL_URL, OPENINGS, PANES } from '../config/room'
import { blueprintEdges } from './blueprintMaterial'

const cache = new WeakMap() // gltf scene → Map(name → geometry)

export function useHouseModel() {
  const { scene } = useGLTF(MODEL_URL)
  let geometries = cache.get(scene)
  if (!geometries) {
    geometries = bake(scene)
    cache.set(scene, geometries)
  }
  return geometries
}

useGLTF.preload(MODEL_URL)

function bake(scene) {
  scene.updateMatrixWorld(true)
  const offset = new THREE.Matrix4().makeTranslation(...MODEL_OFFSET)
  const geometries = new Map()
  scene.traverse((object) => {
    if (!object.isMesh) return
    let geometry = object.geometry.clone()
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(offset, object.matrixWorld))
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    if (OPENINGS[object.name]) geometry = cutOpenings(geometry, OPENINGS[object.name])
    geometry.setAttribute('uv', boxUVs(geometry))
    geometry.computeBoundingBox()
    geometries.set(object.name, geometry)
  })
  // What the model doesn't have: a pane in every window's frame.
  for (const [name, { min, max }] of Object.entries(PANES)) {
    const pane = boxGeometry(min, max)
    pane.setAttribute('uv', boxUVs(pane))
    pane.computeBoundingBox()
    geometries.set(name, pane)
  }
  return geometries
}

// The wall minus a box per opening.
// The cut leaves the wall's faces split up into slivers, which an outline
// taken from the cut wall would draw as stray diagonals. So the cut wall
// carries its own outline (userData.outline, line segments as [x, y, z]
// pairs): the uncut wall's edges plus each opening's box, trimmed to the
// wall's thickness.
const evaluator = new Evaluator()
evaluator.attributes = ['position', 'normal']
evaluator.useGroups = false
function cutOpenings(geometry, boxes) {
  geometry.computeBoundingBox()
  const { min: wallMin, max: wallMax } = geometry.boundingBox
  const outline = blueprintEdges(geometry)
  let wall = new Brush(geometry)
  wall.updateMatrixWorld()
  for (const { min, max } of boxes) {
    const box = boxGeometry(min, max)
    const hole = new Brush(box)
    hole.updateMatrixWorld()
    wall = evaluator.evaluate(wall, hole, SUBTRACTION)
    box.dispose()
    // the opening as drawn: no further than the wall's own faces
    const inWall = (v, i) => THREE.MathUtils.clamp(v, wallMin.getComponent(i), wallMax.getComponent(i))
    const drawn = boxGeometry(min.map(inWall), max.map(inWall))
    outline.push(...blueprintEdges(drawn))
    drawn.dispose()
  }
  geometry.dispose()
  wall.geometry.userData.outline = outline
  return wall.geometry
}

function boxGeometry(min, max) {
  const size = max.map((v, i) => v - min[i])
  const box = new THREE.BoxGeometry(...size)
  box.translate(...min.map((v, i) => v + size[i] / 2))
  return box
}

// UVs in metres: each vertex is projected onto the plane its face mostly
// faces (a wall's side: x/z by height, a floor: x by z).
function boxUVs(geometry) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))]
    const [u, v] = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y]
    uv[i * 2] = u
    uv[i * 2 + 1] = v
  }
  return new THREE.BufferAttribute(uv, 2)
}
