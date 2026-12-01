// Reads the house model (public/models/house.glb) and writes what the game
// needs to know about it before it has loaded: every mesh's name and where it
// is (its box in the world), plus the offset that puts the house on the
// origin. src/config/room.js builds the surfaces and turns from this.
//
// Runs on its own before `npm run dev` and `npm run build`, so it always
// matches the model. After exporting a new house.glb from Blender, nothing
// else needs doing.
//
//   node scripts/house-manifest.mjs [model.glb] [out.json]

import fs from 'node:fs'
import path from 'node:path'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname))
const input = process.argv[2] ?? path.join(root, 'public/models/house.glb')
const output = process.argv[3] ?? path.join(root, 'src/config/house.manifest.json')

// Left out of the house entirely: the grass field (the house stands on the
// plinth) and a hidden leftover block that sometimes gets exported.
const SKIP = new Set(['Ground_Terrain', 'Unused_Hidden_Block'])

const gltf = readGlbJson(input)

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
    meshes.push({ name: node.name, box })
  }
  for (const child of node.children ?? []) visit(child, world)
}
for (const index of gltf.scenes[gltf.scene ?? 0].nodes) visit(index, new Matrix4())

// The house goes on the origin: centred on its walls, standing on y = 0.
const walls = meshes.filter((m) => m.name.startsWith('Wall_'))
const all = meshes.reduce((b, m) => b.union(m.box), new Box3())
const wallBox = walls.reduce((b, m) => b.union(m.box), new Box3())
const centre = wallBox.getCenter(new Vector3())
const offset = [-centre.x, -all.min.y, -centre.z]

const mm = (v) => Math.round(v * 1000) / 1000
const manifest = {
  source: path.relative(root, input),
  offset: offset.map(mm),
  meshes: meshes.map(({ name, box }) => {
    box.translate(new Vector3(...offset))
    return { name, min: box.min.toArray().map(mm), max: box.max.toArray().map(mm) }
  }),
}

fs.writeFileSync(output, JSON.stringify(manifest, null, 1) + '\n')
console.log(`house manifest: ${manifest.meshes.length} meshes → ${path.relative(root, output)}`)

// The JSON chunk of a .glb (binary glTF): 12-byte header, then the first chunk.
function readGlbJson(file) {
  const bytes = fs.readFileSync(file)
  if (bytes.toString('utf8', 0, 4) !== 'glTF') throw new Error(`${file} is not a .glb file`)
  const length = bytes.readUInt32LE(12)
  return JSON.parse(bytes.toString('utf8', 20, 20 + length))
}
