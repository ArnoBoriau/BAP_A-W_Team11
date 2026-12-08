// Reads the house model (public/models/house.glb) and writes what the game
// needs to know about it before it has loaded: every mesh's name and where it
// is (its box in the world), plus the offset that puts the house on the
// origin. A room's floor (Floor_Living, …, not the storeys' slabs) also gets its footprint: its
// triangles seen from above, as [x, z] corners, so the game knows exactly
// where a room is (an L-shaped room isn't its box). src/config/room.js builds the surfaces and turns from this.
//
// Runs on its own before `npm run dev` and `npm run build`, so it always
// matches the model. After exporting a new house.glb from Blender, nothing
// else needs doing.
//
//   node scripts/house-manifest.mjs [model.glb] [out.json]

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const input = process.argv[2] ?? path.join(root, 'public/models/house.glb')
const output = process.argv[3] ?? path.join(root, 'src/config/house.manifest.json')

// Left out of the house entirely: the grass field (the house stands on the
// plinth) and a hidden leftover block that sometimes gets exported.
const SKIP = new Set(['Ground_Terrain', 'Unused_Hidden_Block'])

const { json: gltf, bin } = readGlb(input)
const FOOTPRINT = /^Floor_(?!Ground_Slab$|Upper_Slab$)/

const meshes = []
const visit = (index, parentMatrix) => {
  const node = gltf.nodes[index]
  const local = new Matrix4()
  if (node.matrix) local.fromArray(node.matrix)
  else {
    local.compose(
      new Vector3(...(node.translation ?? [0, 0, 0])),
      new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
      new Vector3(...(node.scale ?? [1, 1, 1])),
    )
  }
  const world = parentMatrix.clone().multiply(local)
  if (node.mesh != null && !SKIP.has(node.name)) {
    const box = new Box3()
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const { min, max } = gltf.accessors[primitive.attributes.POSITION]
      box.union(new Box3(new Vector3(...min), new Vector3(...max)).applyMatrix4(world))
    }
    const footprint = FOOTPRINT.test(node.name) ? triangles(gltf.meshes[node.mesh], world) : undefined
    meshes.push({ name: node.name, box, footprint })
  }
  for (const child of node.children ?? []) visit(child, world)
}
for (const index of gltf.scenes[gltf.scene ?? 0].nodes) visit(index, new Matrix4())

// The house goes on the origin: centred on its walls, standing on y = 0.
const walls = meshes.filter((m) => /^(Wall_|WallCore_|Facade_)/.test(m.name))
const all = meshes.reduce((b, m) => b.union(m.box), new Box3())
const wallBox = walls.reduce((b, m) => b.union(m.box), new Box3())
const centre = wallBox.getCenter(new Vector3())
const offset = [-centre.x, -all.min.y, -centre.z]

const mm = (v) => Math.round(v * 1000) / 1000
const manifest = {
  source: path.relative(root, input),
  offset: offset.map(mm),
  meshes: meshes.map(({ name, box, footprint }) => {
    box.translate(new Vector3(...offset))
    const entry = { name, min: box.min.toArray().map(mm), max: box.max.toArray().map(mm) }
    if (footprint) entry.footprint = footprint.map((t) => t.map(([x, z]) => [mm(x + offset[0]), mm(z + offset[2])]))
    return entry
  }),
}

fs.writeFileSync(output, JSON.stringify(manifest, null, 1) + '\n')
console.log(`house manifest: ${manifest.meshes.length} meshes → ${path.relative(root, output)}`)

// A mesh's triangles in the world, seen from above: [[[x, z] × 3], ...].
function triangles(mesh, world) {
  const out = []
  for (const primitive of mesh.primitives) {
    const points = readAccessor(primitive.attributes.POSITION)
    const corners = []
    for (let i = 0; i < points.length; i += 3) {
      const v = new Vector3(points[i], points[i + 1], points[i + 2]).applyMatrix4(world)
      corners.push([v.x, v.z])
    }
    const index = primitive.indices != null ? readAccessor(primitive.indices) : corners.map((_, i) => i)
    for (let i = 0; i < index.length; i += 3) out.push([corners[index[i]], corners[index[i + 1]], corners[index[i + 2]]])
  }
  return out
}

// An accessor's values as a flat array (positions: x, y, z, x, y, z…).
function readAccessor(index) {
  const accessor = gltf.accessors[index]
  const view = gltf.bufferViews[accessor.bufferView]
  const Type = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[accessor.componentType]
  const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type]
  const offset = bin.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
  return Array.from(new Type(bin.buffer.slice(offset, offset + accessor.count * size * Type.BYTES_PER_ELEMENT)))
}

// A .glb (binary glTF): 12-byte header, a JSON chunk, then the binary chunk.
function readGlb(file) {
  const bytes = fs.readFileSync(file)
  if (bytes.toString('utf8', 0, 4) !== 'glTF') throw new Error(`${file} is not a .glb file`)
  const jsonLength = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
  const binStart = 20 + jsonLength + 8
  const binLength = bytes.readUInt32LE(20 + jsonLength)
  return { json, bin: new Uint8Array(bytes.buffer, bytes.byteOffset + binStart, binLength) }
}
