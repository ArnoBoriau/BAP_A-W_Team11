// npm run sync: copies the house from the game (../agora): the model, its
// surfaces, the materials and how they're drawn, and the game's pixel
// particles (for the tour's transitions). Run it when those change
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
  'pixelRatio.js',
  'ui/FloorButtons.jsx',
  'ui/swatch.js',
  // the floor buttons' drawings
  ...['floor-button.svg', 'floor-button-current.svg', 'floor-hatch.svg', 'floor-frame.svg', 'level-rail.svg'].map((f) => `assets/hud/${f}`),
  // the pixel particles and their material laser, as on the particles screens (the tour's transitions)
  'particles',
  // shadows.js: only what the house marks as changed (the mirrors use it). Its
  // <ShadowsOnDemand /> stays out of the archive's canvases: their lights move
  // with the camera, so their shadows change every frame.
  ...['MirrorProbe.jsx', 'shadows.js', 'Room.jsx', 'Scenery.jsx', 'Surface.jsx', 'plasterMaterial.js', 'pointer.js', 'useHouseModel.js', 'useSurfaceMaterial.js'].map((f) => `scene/${f}`),
]

function copy(from, to) {
  rmSync(to, { recursive: true, force: true })
  mkdirSync(dirname(to), { recursive: true })
  cpSync(from, to, { recursive: true })
}

for (const source of SOURCES) copy(path(`../../agora/src/${source}`), path(`../src/house/${source}`))
// what a hall's screen shows as the turn goes: the game's, not the archive's
rmSync(path('../src/house/particles/sides.js'))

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
