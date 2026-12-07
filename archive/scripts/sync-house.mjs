// npm run sync: copies the house from the game (../agora): the model, its
// surfaces, the materials and how they're drawn. Run it when those change
// there. The copies are in git, so the archive builds and deploys on its own,
// and stays as it was at the event once agora moves on.
// Don't edit the copies in src/house (hands/ is the archive's own).

import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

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
copy(path('../../agora/public/models/house.glb'), path('../public/models/house.glb'))
console.log('Copied the house from agora.')
