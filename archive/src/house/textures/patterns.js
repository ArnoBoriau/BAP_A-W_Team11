// Procedural, seamlessly tiling textures drawn on a canvas, one per material.
// No image assets needed, so the prototype runs offline and stays small.
// The look comes from the material's family (families.js) and its row's
// colour and settings. Each canvas is drawn the first time it's needed (a
// swatch on screen, a surface in the house) and cached.

import * as THREE from 'three'
import { FAMILIES, finish } from './families'
import { SIZE, fill, hash, seededRandom } from './draw'

const canvasCache = new Map()
const textureCache = new Map()
const swatchCache = new Map()

// Does this material have a drawn texture (or only settings, like glass)?
export const hasPattern = (material) => !!FAMILIES[material.family]?.paint

export function getPatternCanvas(material) {
  if (!canvasCache.has(material.id)) {
    let canvas
    try {
      canvas = paint(material)
    } catch (error) {
      // a setting in the row's params that the painter can't handle: just the colour
      console.warn(`[materials] can't draw "${material.id}": ${error.message}`)
      canvas = blankCanvas()
      fill(canvas.getContext('2d'), material.row.color)
    }
    canvasCache.set(material.id, canvas)
  }
  return canvasCache.get(material.id)
}

function blankCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  return canvas
}

function paint(material) {
  const canvas = blankCanvas()
  const ctx = canvas.getContext('2d')
  const rand = seededRandom(hash(material.id))
  if (material.row.params.rotate) {
    // a quarter turn, for any family: stems standing up (reed, thatch), bark's fissures
    const flat = blankCanvas()
    FAMILIES[material.family].paint(flat.getContext('2d'), rand, material.row)
    ctx.translate(SIZE / 2, SIZE / 2)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(flat, -SIZE / 2, -SIZE / 2)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  } else {
    FAMILIES[material.family].paint(ctx, rand, material.row)
  }
  finish(ctx, rand, material.row) // sparkle, slab joints: any family
  return canvas
}

/** Shared base texture. Clone it per surface to set an individual repeat. */
export function getPatternTexture(material) {
  if (!textureCache.has(material.id)) {
    const texture = new THREE.CanvasTexture(getPatternCanvas(material))
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 8
    textureCache.set(material.id, texture)
  }
  return textureCache.get(material.id)
}

export function getPatternSwatch(material) {
  if (!swatchCache.has(material.id)) swatchCache.set(material.id, getPatternCanvas(material).toDataURL('image/jpeg', 0.85))
  return swatchCache.get(material.id)
}

// CSS background for a family without a texture.
export const familySwatch = (material) => FAMILIES[material.family]?.swatch?.(material.row) ?? material.row.color
