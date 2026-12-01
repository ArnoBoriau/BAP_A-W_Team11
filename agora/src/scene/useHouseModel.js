// The designer's house (config/room.js), loaded once: every mesh of the model
// as a geometry in world space (moved onto the origin with MODEL_OFFSET), by
// its name. The model's own materials and UVs are dropped: a surface gets its
// material from the game, and texture coordinates in metres, projected from
// the side each face looks to, so a material's texture has the same
// real-world size everywhere.
// Nothing is cut or split here: the model has a mesh per surface, with its
// openings in it.

import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { MODEL_OFFSET, MODEL_URL } from '../config/room'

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
    const geometry = object.geometry.clone()
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(offset, object.matrixWorld))
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    geometry.setAttribute('uv', boxUVs(geometry))
    geometry.computeBoundingBox()
    geometries.set(object.name, geometry)
  })
  return geometries
}

// UVs in metres: each vertex is projected onto the plane its face mostly
// faces (a wall: x/z by height, a floor: x by z).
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
