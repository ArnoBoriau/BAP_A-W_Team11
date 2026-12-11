// The boxes a computer draws around what it recognises (the designers'
// "Inspiration particles" board): many tiny ones in clusters, some medium, a
// few large ones that name the material. They really look: each is put on a
// particle, follows it, and the bigger ones close in on the lit pixels around it.
//
// A new material is recognised again: its swarm gets a new tracker, and the
// boxes come in one by one.

import { createRandom } from '../engine/random.js'
import { ROWS } from './swarm.js'

// Sizes in pixels of the grid, times in seconds. `count`: how many at most.
export const KINDS = {
  large: { count: 3, width: [16, 32], height: [14, 26], life: [4, 8], fits: true, label: true, alpha: 0.6 },
  medium: { count: 7, width: [5, 10], height: [6, 12], life: [2.5, 5], fits: true, label: false, alpha: 0.75 },
  small: { count: 34, width: [2, 3], height: [2, 4], life: [1.2, 3.5], fits: false, label: false, alpha: 0.9 },
}
const ARRIVE = 2 // the first ones come in over this long
const PAUSE = [0.2, 1.4] // before a lost box looks for something new
const LOOK = 0.1 // how often a box looks where its particle is: it steps, like a tracker
const CLUSTER = 0.7 // the chance that a small box goes near the previous one
const NEAR = 0.06 // how near (screen heights)
const LIT = 0.15 // a pixel this lit counts as something
const BLINK = 0.06 // a box flickers on
const BG = '#0e1111' // the screen's own (canvas.js)
export const COLOR = '225, 238, 255'
const FONT = (u) => `500 ${13 * u}px 'JetBrains Mono', ui-monospace, Menlo, monospace`

export function createTracker(swarm, now) {
  const random = createRandom(swarm.recipe.seed + 2)
  const between = ([a, b]) => a + (b - a) * random()
  const whole = ([a, b]) => Math.round(between([a, b]))
  const lit = (col, row) => {
    if (col < 0 || col >= swarm.cols || row < 0 || row >= ROWS) return false
    const i = row * swarm.cols + col
    return swarm.white[i] > LIT || swarm.blue[i] > LIT
  }
  const slots = Object.values(KINDS).flatMap((kind) =>
    Array.from({ length: kind.count }, () => ({ kind, box: null, next: now + random() * ARRIVE })),
  )
  let lastSmall = -1

  // A lit particle to look at, or -1.
  function find(kind) {
    const near = !kind.fits && lastSmall >= 0 && lastSmall < swarm.count && random() < CLUSTER
    for (let n = 0; n < 60; n++) {
      const i = Math.floor(random() * swarm.count)
      if (near && Math.hypot(swarm.xs[i] - swarm.xs[lastSmall], swarm.ys[i] - swarm.ys[lastSmall]) > NEAR) continue
      if (lit(Math.floor(swarm.xs[i] * ROWS), Math.floor(swarm.ys[i] * ROWS))) return i
    }
    return -1
  }

  // Where a box is now: { left, top, right, bottom, score }, or null when it lost it.
  function look({ kind, particle, width, height }) {
    if (particle >= swarm.count) return null
    const col = Math.floor(swarm.xs[particle] * ROWS)
    const row = Math.floor(swarm.ys[particle] * ROWS)
    const left = col - Math.floor(width / 2)
    const top = row - Math.floor(height / 2)
    if (!kind.fits) {
      return lit(col, row) ? { left, top, right: left + width, bottom: top + height } : null
    }
    const found = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    let count = 0
    for (let r = top; r < top + height; r++) {
      for (let c = left; c < left + width; c++) {
        if (!lit(c, r)) continue
        count++
        found.left = Math.min(found.left, c)
        found.right = Math.max(found.right, c + 1)
        found.top = Math.min(found.top, r)
        found.bottom = Math.max(found.bottom, r + 1)
      }
    }
    if (count < 4 || found.right - found.left < 3 || found.bottom - found.top < 3) return null
    return { ...found, score: 0.8 + 0.19 * Math.min(1, (count / (width * height)) * 4) }
  }

  function step(clock) {
    for (const slot of slots) {
      const { kind } = slot
      if (!slot.box && clock >= slot.next) {
        const particle = find(kind)
        if (particle >= 0) {
          if (!kind.fits) lastSmall = particle
          slot.box = { kind, particle, width: whole(kind.width), height: whole(kind.height), born: clock, until: clock + between(kind.life), lookAt: 0, rect: null }
        } else slot.next = clock + between(PAUSE)
      }
      const box = slot.box
      if (!box) continue
      if (clock >= box.lookAt) {
        box.rect = look(box)
        box.lookAt = clock + LOOK
      }
      if (!box.rect || clock > box.until) {
        slot.box = null
        slot.next = clock + between(PAUSE)
      }
    }
  }

  // from(col, row): a pixel's distance to the laser's front (see canvas.js):
  // only the boxes on this swarm's side of it.
  function draw(ctx, H, clock, from) {
    const cell = H / ROWS
    const u = H / 1080
    for (const { box } of slots) {
      if (!box) continue
      const { kind, rect } = box
      if (from && from((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2) < 0) continue
      const age = clock - box.born
      if (age < BLINK * 4 && Math.floor(age / BLINK) % 2) continue
      const label = kind.label ? `${swarm.recipe.material.label} ${rect.score.toFixed(2)}` : null
      drawBox(ctx, rect.left * cell, rect.top * cell, (rect.right - rect.left) * cell, (rect.bottom - rect.top) * cell, kind, u, label)
    }
  }

  return { step, draw }
}

// One box, in px; u: one px of the 1080p design. Also drawn by the material
// laser on the player screens (ui/MaterialLaser.jsx), so both look alike.
export function drawBox(ctx, x, y, w, h, kind, u, label = null) {
  const color = `rgba(${COLOR}, ${kind.alpha})`
  ctx.lineWidth = 1.5 * u
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.strokeRect(x, y, w, h)
  if (label) {
    // on the box, or in it at the top of the screen; dark behind it, so the pixels don't get in the way
    ctx.font = FONT(u)
    ctx.textBaseline = 'bottom'
    const bottom = y > 20 * u ? y : y + 20 * u
    ctx.fillStyle = BG
    ctx.fillRect(x - u, bottom - 20 * u, ctx.measureText(label).width + 12 * u, 19 * u)
    ctx.fillStyle = `rgba(${COLOR}, 0.9)`
    ctx.fillText(label, x + 4 * u, bottom - 4 * u)
  } else if (kind.fits) {
    // its tag, and a dot in the middle
    ctx.fillRect(x, y - 5 * u, Math.min(w, 34 * u), 3 * u)
    ctx.fillRect(x + w / 2 - 1.5 * u, y + h / 2 - 1.5 * u, 3 * u, 3 * u)
  } else ctx.fillRect(x, y - 4 * u, w + (w < 25 * u ? 24 : 14) * u, 2 * u)
}
