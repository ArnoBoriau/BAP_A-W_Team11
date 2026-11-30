// The computer, in the FaceTime-like tile: when it plays the other hall, the
// call shows this instead of a person. From the designers' "Computer plays"
// frame (Figma, BAP - Design → Design process): a grid of round dots on the
// dark background, inside a soft, wide ellipse; light blue in the middle,
// deeper blue outwards, fading out at the edge.
//
// It lives: the ellipse breathes (slowly grows and shrinks, brightening as it
// does), and a soft wave runs through the dots from left to right. Every dot
// also has a little brightness of its own, so the middle isn't one flat
// colour (as in the frame).
//
// All sizes come from the 1920 × 1080 frame and scale with the canvas. On a
// small canvas (the tile) the grid gets coarser: fewer, bigger dots in the
// same ellipse, so it doesn't turn into specks (see coarseness).
//
// The breath: the ellipse grows, the dots swell and the middle brightens on
// the in-breath, and it all sinks back on the out-breath.

import { fit } from './figure'

const FRAME_W = 1920
const FRAME_H = 1080
const STEP_X = 36.3 // dot grid spacing in the frame (px)
const STEP_Y = 25
const DOT_R = 5.4
const RX = 600 // the ellipse the dots show in (half width, half height)
const RY = 245

const BACKGROUND = [14, 17, 17] // the frame's #0e1111
// Colour by distance from the middle (0 = centre, 1 = the ellipse's edge).
const LIGHT = [92, 182, 232]
const MID = [0, 119, 194]
const DEEP = [10, 70, 110]

const BREATH_S = 5 // one breath, in and out
const BREATH = 0.16 // how much the ellipse grows on the in-breath
const BREATH_DOT = 0.22 // how much each dot swells on the in-breath
const BREATH_LIGHT = 0.3 // how much lighter the dots get on the in-breath
const BREATH_DIM = 0.25 // how much the whole field dims on the out-breath
const WAVE_SPEED = 1.1 // the wave through the dots (radians per second)

// A fixed 0…1 per dot, so its own brightness doesn't flicker.
const hash = (i, j) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const mixRgb = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t)
// Grid and dots bigger on a small canvas: × 1 at full screen (1200 CSS px and
// up), up to × COARSE_MAX at tile size (320 CSS px).
const COARSE_MAX = 1.25
const coarseness = (cssWidth) => 1 + (COARSE_MAX - 1) * Math.min(1, Math.max(0, (1200 - cssWidth) / (1200 - 320)))

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

// Draws the computer over whatever is on the canvas; `amount` (0…1) fades it
// in and out, so the tile can cross over from the person to the computer.
export function drawComputer(canvas, { time, amount = 1 }) {
  if (amount <= 0.001) return
  const ctx = fit(canvas)
  const { width: w, height: h } = canvas
  const s = Math.min(w / FRAME_W, h / FRAME_H)
  const cx = w / 2
  const cy = h / 2

  ctx.globalAlpha = amount
  ctx.filter = 'none'
  ctx.fillStyle = `rgb(${BACKGROUND.join(',')})`
  ctx.fillRect(0, 0, w, h)

  // the breath: 0 (out) … 1 (in), eased like a breath, not a pendulum
  const breath = 0.5 - 0.5 * Math.cos((time / BREATH_S) * Math.PI * 2)
  const grow = 1 + BREATH * breath
  const rx = RX * s * grow
  const ry = RY * s * grow
  const coarse = coarseness(canvas.clientWidth || w)
  const stepX = STEP_X * s * coarse
  const stepY = STEP_Y * s * coarse
  const dotR = DOT_R * s * coarse * (1 + BREATH_DOT * breath)
  const glow = 1 - BREATH_DIM * (1 - breath)
  const nx = Math.ceil((rx * 1.1) / stepX)
  const ny = Math.ceil((ry * 1.1) / stepY)

  for (let j = -ny; j <= ny; j++) {
    for (let i = -nx; i <= nx; i++) {
      // the grid stays put; the ellipse breathes over it
      const x = cx + i * stepX
      const y = cy + j * stepY
      const dx = (x - cx) / rx
      const dy = (y - cy) / ry
      const d = Math.sqrt(dx * dx + dy * dy)
      const shown = 1 - smooth(0.45, 1.05, d)
      if (shown < 0.02) continue

      const own = hash(i, j) - 0.5
      // the wave: a soft swell running left to right, strongest in the middle
      const wave = Math.sin(dx * 2.4 - time * WAVE_SPEED + dy * 0.8) * (1 - smooth(0, 0.9, d))
      const lightness = Math.min(1, Math.max(0, 1.1 - d * 1.2 + own * 0.35 + wave * 0.18 + breath * BREATH_LIGHT))
      const rgb = lightness > 0.5 ? mixRgb(MID, LIGHT, (lightness - 0.5) * 2) : mixRgb(DEEP, MID, lightness * 2)

      ctx.globalAlpha = amount * shown * glow
      ctx.fillStyle = `rgb(${rgb.map(Math.round).join(',')})`
      ctx.beginPath()
      ctx.arc(x, y, dotR * (1 + wave * 0.12), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1
}
