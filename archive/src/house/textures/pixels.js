// A material as a small square of pixels: its texture, very small (a flat
// colour when it has none). The material laser (ui/MaterialLaser.jsx) builds
// it in its frame, and the particles screen (particles/render/canvas.js) shows
// it, tiled, at the laser's front: the same mosaic on both screens.

import { getPatternCanvas } from './patterns'

// `cells` × `cells` pixels. colour(col, row) → [r, g, b]; outside the square it tiles.
export function materialPixels(material, cells) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = cells
  const ctx = canvas.getContext('2d')
  if (material.pattern) ctx.drawImage(getPatternCanvas(material), 0, 0, cells, cells)
  else {
    ctx.fillStyle = material.row.color
    ctx.fillRect(0, 0, cells, cells)
  }
  const { data } = ctx.getImageData(0, 0, cells, cells)
  const wrap = (n) => ((n % cells) + cells) % cells
  return (col, row) => {
    const i = (wrap(row) * cells + wrap(col)) * 4
    return [data[i], data[i + 1], data[i + 2]]
  }
}
