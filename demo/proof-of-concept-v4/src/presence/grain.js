// Film grain, as in the designers' "Abstract camera" frames: one noise tile,
// laid over a shape (only where the shape is: 'source-atop') at a random
// offset every frame, so it shimmers like film. Used by the silhouette
// (presence/ghost.js) and the hand (presence/figure.js).

let tile = null
function grainTile() {
  if (tile) return tile
  tile = document.createElement('canvas')
  tile.width = tile.height = 128
  const g = tile.getContext('2d')
  const img = g.createImageData(128, 128)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = Math.random() * 55
  }
  g.putImageData(img, 0, 0)
  return tile
}

// Grains what's already drawn on this 2D context (and nothing around it).
export function addGrain(g, w, h) {
  const t = grainTile()
  const ox = -Math.random() * t.width
  const oy = -Math.random() * t.height
  g.save()
  g.globalCompositeOperation = 'source-atop'
  g.fillStyle = g.createPattern(t, 'repeat')
  g.translate(ox, oy)
  g.fillRect(-ox, -oy, w, h)
  g.restore()
}
