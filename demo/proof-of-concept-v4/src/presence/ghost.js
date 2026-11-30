// Draws the tiny silhouette (presence/silhouette.js) as the designers' glowing
// figure ("Abstract camera dark", Figma BAP - Design): the person's real
// shape, very soft, in blue, lighter where they are lighter (the head, the
// face), fading out towards the bottom, with film grain over it.
//
//   48 × 36 image → tinted pixel by pixel (lightness → blue gradient)
//                 → scaled up over the tile like a camera feed ("cover")
//                 → blurred twice: a wide glow, then the softer body
//                 → grain on the figure only
// Consecutive images are eased into each other, so the figure moves smoothly
// at ~15 images a second and never flickers.

import { fit } from './figure'

const EASE = 10 // how fast the drawn image follows a new one (1/s)
const FADE = 3 // fade in / out when a person appears or goes (1/s)

// lightness 0…1 → colour, from the design: deep blue, agora blue, a light
// blue-lilac for the brightest parts (the face, as the head in the design)
const STOPS = [
  [0, [6, 34, 60]],
  [0.4, [12, 96, 160]],
  [0.7, [52, 140, 210]],
  [1, [160, 194, 240]],
]
function gradient(t) {
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i]
    const [t0, c0] = STOPS[i - 1]
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0)
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k]
    }
  }
  return STOPS.at(-1)[1]
}
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

// Film grain: one noise tile, shifted every frame.
let grainTile = null
function grain() {
  if (grainTile) return grainTile
  grainTile = document.createElement('canvas')
  grainTile.width = grainTile.height = 128
  const g = grainTile.getContext('2d')
  const img = g.createImageData(128, 128)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = Math.random() * 55
  }
  g.putImageData(img, 0, 0)
  return grainTile
}

export function createGhost() {
  let cols = 0
  let rows = 0
  let person = null // eased, 0…1 per cell
  let light = null
  let target = null
  let shown = 0
  const small = document.createElement('canvas')
  const layer = document.createElement('canvas')

  // image: the latest { cols, rows, data } or null (nobody / nothing came in)
  function update(image, dt) {
    if (image && (image.cols !== cols || image.rows !== rows)) {
      cols = image.cols
      rows = image.rows
      person = new Float32Array(cols * rows)
      light = new Float32Array(cols * rows)
      small.width = cols
      small.height = rows
    }
    if (image) target = image
    shown += ((image ? 1 : 0) - shown) * (1 - Math.exp(-dt * FADE))
    if (!target || !person) return
    const k = 1 - Math.exp(-dt * EASE)
    const d = target.data
    for (let i = 0; i < cols * rows; i++) {
      person[i] += (d[i * 2] / 255 - person[i]) * k
      light[i] += (d[i * 2 + 1] / 255 - light[i]) * k
    }
  }

  // Draws over what's on the canvas (the background); `aspect`: the camera's.
  function draw(canvas, { aspect = 4 / 3, amount = 1 }) {
    const alpha = shown * amount
    if (!person || alpha < 0.02) return
    const ctx = fit(canvas)
    const { width: w, height: h } = canvas

    // Lightness relative to this person (dark clothes vs. a light face),
    // so the head reads lighter whatever the room's light is.
    let lo = 1
    let hi = 0
    for (let i = 0; i < cols * rows; i++) {
      if (person[i] < 0.5) continue
      lo = Math.min(lo, light[i])
      hi = Math.max(hi, light[i])
    }
    const range = Math.max(hi - lo, 0.15)

    const sctx = small.getContext('2d')
    const img = sctx.createImageData(cols, rows)
    for (let r = 0; r < rows; r++) {
      const fade = 1 - 0.85 * smooth(0.55, 1, r / rows) // the body fades out downwards
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        const [R, G, B] = gradient(Math.min(1, Math.max(0, (light[i] - lo) / range)))
        img.data[i * 4] = R
        img.data[i * 4 + 1] = G
        img.data[i * 4 + 2] = B
        img.data[i * 4 + 3] = 255 * person[i] * fade
      }
    }
    sctx.putImageData(img, 0, 0)

    // The camera frame over the tile: "cover", like a video call (as figure.js).
    const s = Math.max(w / aspect, h)
    const dw = aspect * s
    const dh = s
    const dx = (w - dw) / 2
    const dy = (h - dh) / 2

    // the figure on its own layer: soft body, then grain on it only
    layer.width = w
    layer.height = h
    const g = layer.getContext('2d')
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.filter = `blur(${w * 0.022}px)`
    g.drawImage(small, dx, dy, dw, dh)
    g.filter = 'none'
    g.globalCompositeOperation = 'source-atop'
    const tile = grain()
    const ox = -Math.random() * tile.width
    const oy = -Math.random() * tile.height
    g.fillStyle = g.createPattern(tile, 'repeat')
    g.translate(ox, oy)
    g.fillRect(-ox, -oy, w, h)

    // onto the tile: a wide glow, then the figure
    ctx.globalAlpha = alpha * 0.55
    ctx.filter = `blur(${w * 0.05}px)`
    ctx.drawImage(layer, 0, 0)
    ctx.globalAlpha = alpha
    ctx.filter = 'none'
    ctx.drawImage(layer, 0, 0)
    ctx.globalAlpha = 1
  }

  return { update, draw, presence: () => shown }
}
