// npm run sync: copies the house from the game (../agora): the model, its
// surfaces, the materials and how they're drawn. Run it when those change
// there. The copies are in git, so the archive builds and deploys on its own,
// and stays as it was at the event once agora moves on.
// The model is made smaller on the way (Draco, about a tenth: phones download it
// too), and the decoder for that comes along, so the site needs no other server.
// Don't edit the copies in src/house (hands/ is the archive's own).

import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import { draco } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))

const SOURCES = [
  'config',
  'data',
  'textures',
  'ui/FloorButtons.jsx',
  'ui/swatch.js',
  ...['MirrorProbe.jsx', 'Room.jsx', 'Scenery.jsx', 'Surface.jsx', 'plasterMaterial.js', 'pointer.js', 'useHouseModel.js', 'useSurfaceMaterial.js'].map((f) => `scene/${f}`),
]

function copy(from, to) {
  rmSync(to, { recursive: true, force: true })
  mkdirSync(dirname(to), { recursive: true })
  cpSync(from, to, { recursive: true })
}

for (const source of SOURCES) copy(path(`../../agora/src/${source}`), path(`../src/house/${source}`))

const io = new NodeIO()
  .registerExtensions([KHRDracoMeshCompression])
  .registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() })
const model = await io.read(path('../../agora/public/models/house.glb'))
for (const mesh of model.getRoot().listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    // the site makes its own texture coordinates (src/house/scene/useHouseModel.js)
    for (const name of primitive.listSemantics()) if (name.startsWith('TEXCOORD')) primitive.setAttribute(name, null)
  }
}
await model.transform(draco({ quantizePosition: 16, quantizeNormal: 12 }))
await io.write(path('../public/models/house.glb'), model)
for (const file of ['draco_wasm_wrapper.js', 'draco_decoder.wasm', 'draco_decoder.js']) {
  copy(path(`../node_modules/three/examples/jsm/libs/draco/gltf/${file}`), path(`../public/draco/${file}`))
}
console.log('Copied the house from agora.')
