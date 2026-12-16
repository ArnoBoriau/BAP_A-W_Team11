// Glitches over the laser animation (MaterialLaser.jsx): torn strips in cyan
// and red that jump, split and drop out, in short bursts. Between bursts only the
// two streaks of the design are left, twitching: the "Effects" layer every
// screen of the design has (Line 2, Line 3), which ui/GlitchLines.jsx draws
// on every screen, so here only the bursts are left.

import { PIXEL_RATIO } from '../pixelRatio'

const CYAN = 'rgba(0, 229, 255, '
const RED = 'rgba(255, 26, 51, '
// Where the two streaks are: the design puts them somewhere else on every
// screen (Line 2, cyan, 760 × 6; Line 3, red, 420 × 10), as the top left of
// each in the design (1920 × 1080).
export const PLACES = {
  lobby: [[437, 118], [1247, 810]], // waiting, the meeting (1003:63513, 64519, 64617)
  step0: [[350, 647], [520, 146]], // the hand steps: Move your hand (63579)…
  step1: [[367, 244], [1247, 810]], // 63798
  step2: [[380, 286], [1300, 778]], // 63973
  step3: [[350, 647], [1295, 900]], // 64148
  step4: [[350, 647], [520, 146]], // 64323
  switch: [[324, 238], [1381, 833]], // the cards between turns, material sent (66203, 67993, 69280)
  game: [[420, 297], [1180, 770]], // the picker, the house, material received…
}
const streaksOf = (place) => {
  const [[ax, ay], [bx, by]] = PLACES[place] ?? PLACES.game
  return [
    { x: ax + 380, y: ay + 3, width: 760, color: CYAN },
    { x: bx + 210, y: by + 5, width: 420, color: RED },
  ]
}
const CALM_STEP = 0.13 // seconds a frame of the glitch stays: it jumps, it never glides
const BURST_STEP = 0.08
const EXTRA = 3 // streaks more at the height of a burst

// The same number (0…1) for the same step, strip and salt.
const chance = (a, b, c) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return n - Math.floor(n)
}

// How hard it glitches at time t, 0…1. bursts: [[start, duration]]
export function glitchPower(bursts, t) {
  const burst = bursts.find(([start, duration]) => t >= start && t < start + duration)
  return burst ? 1 - ((t - burst[0]) / burst[1]) * 0.6 : 0
}

// streaks: false leaves the two home streaks to whoever else draws them; only the bursts' extras are drawn
export function drawGlitch(canvas, t, power, { streaks = true, place = 'game' } = {}) {
  const STREAKS = streaksOf(place)
  const w = Math.round(canvas.clientWidth * PIXEL_RATIO)
  const h = Math.round(canvas.clientHeight * PIXEL_RATIO)
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!w || !h) return
  ctx.globalCompositeOperation = 'lighter' // where cyan and red overlap: white
  // on the design's 1920 × 1080 frame, in the middle of a screen of any shape
  const u = Math.min(w / 1920, h / 1080)
  ctx.save()
  ctx.translate((w - 1920 * u) / 2, (h - 1080 * u) / 2)

  const step = Math.floor(t / (power ? BURST_STEP : CALM_STEP))
  const extra = Math.round(power * EXTRA)
  for (let c = 0; c < STREAKS.length + extra; c++) {
    const r = (salt) => chance(step, c, salt)
    if (!streaks && c < STREAKS.length) continue
    if (r(0) < (power ? 0.15 : 0.35)) continue // dropped out
    const home = STREAKS[c] ?? { x: r(1) * 1920, y: r(2) * 1080, width: 120 + r(3) * 380, color: r(4) < 0.6 ? CYAN : RED }
    tear(ctx, u, u, home, power, (salt) => r(10 + salt))
  }
  ctx.restore()
  ctx.globalCompositeOperation = 'source-over'
}

// One torn streak: a few strips side by side and on top of each other, each
// with a ghost in the other colour, and loose blocks at its ends.
function tear(ctx, sx, sy, { x, y, width, color }, power, r) {
  const other = color === CYAN ? RED : CYAN
  const jump = (r(0) - 0.5) * (40 + power * 110) // the whole streak, sideways
  const split = (3 + r(1) * 18) * (0.4 + power)
  const alpha = 0.16 + power * 0.16
  const rect = (fill, a, left, top, wide, high) => {
    ctx.fillStyle = `${fill}${a.toFixed(2)})`
    ctx.fillRect(left * sx, top * sy, wide * sx, high * sy)
  }

  const strips = 3 + Math.floor(r(2) * 4)
  for (let i = 0; i < strips; i++) {
    const s = (salt) => r(20 + i * 7 + salt)
    const wide = width * (0.12 + s(0) * 0.5)
    const high = 2 + s(1) ** 3 * (5 + power * 7)
    const left = x - width / 2 + jump + s(2) * (width - wide) + (s(3) - 0.5) * power * 40
    const top = y + (s(4) - 0.5) * (14 + power * 26)
    rect(color, alpha, left - split, top, wide, high)
    rect(other, alpha * (0.35 + power * 0.4), left + split, top, wide * 0.8, Math.max(2, high * 0.6))
  }
  for (let i = 0; i < 5; i++) {
    const s = (salt) => r(80 + i * 3 + salt)
    const side = s(0) < 0.5 ? -1 : 1
    rect(color, alpha, x + jump + side * (width / 2 + s(1) * 70), y + Math.floor((s(2) - 0.5) * 6) * 10, 8, 8)
  }
}

// The title and the material tear along: what to set on them. Calm: nothing.
export function glitchShift(t, power) {
  const step = Math.floor(t / BURST_STEP)
  if (!power || chance(step, 1, 1) < 0.3) return { shadow: 'none', transform: 'none' }
  const dx = (chance(step, 2, 1) - 0.5) * 6 * power
  const split = (1 + chance(step, 3, 1) * 2) * power
  return {
    shadow: `${-split}px 0 ${RED}0.6), ${split}px 0 ${CYAN}0.6)`,
    transform: `translateX(${dx.toFixed(1)}px) skewX(${((chance(step, 4, 1) - 0.5) * 2 * power).toFixed(1)}deg)`,
  }
}
