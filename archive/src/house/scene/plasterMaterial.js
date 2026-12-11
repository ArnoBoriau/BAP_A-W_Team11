// The look of a surface nobody has filled in yet (BLANK in config/materials.js),
// and of the scenery (furniture without a material, stairs, railings): white
// plaster, like an architect's white model. Opaque and matte, lit and shadowed
// like the finished parts, with a faint grain so it reads as plaster and not
// as flat paint. No outlines: only the part you point at or picked gets one
// (Surface.jsx), so the house stays calm.

import * as THREE from 'three'

export const PLASTER_COLOR = '#d5d2cc' // off-white, a little grey
const GRAIN_METRES = 0.5 // one repeat of the grain (the model's UVs are in metres)
const GRAIN_BUMP = 0.6

export function createPlasterMaterial(overrides) {
  return new THREE.MeshStandardMaterial({
    color: PLASTER_COLOR,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.6,
    bumpMap: grain(),
    bumpScale: GRAIN_BUMP,
    ...overrides,
    userData: { baseOpacity: 1 }, // the fade (Surface.jsx) fades from here
  })
}

// Soft noise, made once and shared by every plaster surface.
let grainTexture = null
function grain() {
  if (grainTexture) return grainTexture
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const v = 118 + Math.random() * 20
    image.data.set([v, v, v, 255], i * 4)
  }
  ctx.putImageData(image, 0, 0)
  // blur it a little: plaster is grainy, not speckled
  ctx.filter = 'blur(1px)'
  ctx.drawImage(canvas, 0, 0)
  grainTexture = new THREE.CanvasTexture(canvas)
  grainTexture.wrapS = grainTexture.wrapT = THREE.RepeatWrapping
  grainTexture.repeat.set(1 / GRAIN_METRES, 1 / GRAIN_METRES)
  return grainTexture
}

// A part's outline (hover, selection), as line segments ([x, y, z] pairs).
// `angle`: the least bend (degrees) that gets a line; furniture uses more, so
// its rounded bevels don't turn into a scribble.
export function outlineEdges(geometry, { angle = 15 } = {}) {
  const edges = new THREE.EdgesGeometry(geometry, angle)
  const from = edges.attributes.position.array
  edges.dispose()
  const points = []
  for (let i = 0; i < from.length; i += 6) points.push([from[i], from[i + 1], from[i + 2]], [from[i + 3], from[i + 4], from[i + 5]])
  return points
}
