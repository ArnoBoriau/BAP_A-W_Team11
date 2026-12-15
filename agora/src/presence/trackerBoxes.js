// The boxes a computer draws around what it recognises, over a camera view
// (Figma BAP - Design, "Camera" 1003:63403), made like the particles'
// tracker (particles/render/tracker.js and its drawBox), here for the active
// hand, the bright one, and for the head when no hand is in view:
//
//   the hand (or the head) → one big white box with a square on each corner;
//              with no hand a second, wider one under the head, for the body
//   small and medium boxes → tiny detections like the particles' ones: a thin
//              box with a tag; the medium ones a dot in the middle. Nearly all
//              of them gather in clusters along the big box's edge, mostly
//              its left and right sides, as in the design; a few sit on other
//              parts of the person: the face, shoulders, elbows.
//
// They look the way a tracker does: positions snap to a grid, a few times a
// second, boxes live 1–8 s, flicker in, and look for something new after a
// pause. Sizes are in grid cells of the tile (as the particles' are in cells
// of the screen), so they work in the small corner tile and the big ones.
// `draw` is called by figure.js after the figure.

import { drawBox } from '../particles/render/tracker'
import { ROWS } from '../particles/render/swarm'

const COLOR = '225, 238, 255'
const STEP = 0.1 // how often boxes look where their thing is (s)
const FOLLOW = 9 // how fast the big box eases to it (1/s)
const FADE = 4 // fade in and out with the hand (1/s)
const BLINK = 0.06 // a new box flickers on
const PAUSE = [0.2, 1.4] // before a lost box looks for something new
const ELSEWHERE = 0.08 // chance that a box goes on another part of the person

// Like the particles': sizes in cells, times in seconds.
const KINDS = {
  medium: { count: 6, width: [5, 10], height: [6, 12], life: [2.5, 5], fits: true, alpha: 0.75 },
  small: { count: 26, width: [2, 3], height: [2, 4], life: [1.2, 3.5], fits: false, alpha: 0.9 },
}

const rand = (a, b) => a + Math.random() * (b - a)
const between = ([a, b]) => rand(a, b)

export function createTrackerBoxes() {
  let hand = null // the big box { x, y, w, h }, eased
  let handTarget = null
  let body = null // the body's box, only while no hand is in view
  let bodyTarget = null
  let bodyShown = 0
  let lookAt = 0
  let last = 0
  let shown = 0
  const slots = Object.values(KINDS).flatMap((kind) => Array.from({ length: kind.count }, () => ({ kind, box: null, next: rand(0, 1.5) })))

  // The clusters: spots on the big box's edge (mostly the left and right
  // sides, like the design) that the small boxes gather at; each is
  // moved to somewhere else on the edge every few seconds.
  const clusters = Array.from({ length: 4 }, () => ({ side: 'L', t: 0.5, until: 0 }))
  function roll(c, now) {
    const r = Math.random()
    c.side = r < 0.38 ? 'L' : r < 0.76 ? 'R' : r < 0.88 ? 'T' : 'B'
    c.t = rand(0.08, 0.92)
    c.until = now + rand(3, 7)
  }

  // Where a new box goes: { anchor: 'hand' | point index, ox, oy } with the
  // offset in cells (from the hand's centre or the point). Nearly all of
  // them straddle the big box's edge at one of the clusters.
  function place(spots, cell, now) {
    const indices = Object.keys(spots)
    if (indices.length && Math.random() < ELSEWHERE) {
      const anchor = indices[Math.floor(Math.random() * indices.length)]
      return { anchor, ox: rand(-4, 4), oy: rand(-4, 4) }
    }
    const c = clusters[Math.floor(Math.random() * clusters.length)]
    if (now > c.until) roll(c, now)
    const w = hand.w / cell
    const h = hand.h / cell
    const out = rand(-1, 4) // across the edge: a little inside, mostly outside
    let ox
    let oy
    if (c.side === 'L' || c.side === 'R') {
      ox = (c.side === 'L' ? -1 : 1) * (w / 2 + out)
      oy = (c.t - 0.5) * h
    } else {
      oy = (c.side === 'T' ? -1 : 1) * (h / 2 + out)
      ox = (c.t - 0.5) * w
    }
    return { anchor: 'hand', ox: ox + rand(-3, 3), oy: oy + rand(-3, 3) }
  }

  // geometry: { hand: {x, y, w, h} | null (the hand, or the head), body: {x, y, w, h} | null,
  // spots: { index: [x, y] } } in px.
  // Draws on ctx (the tile's, at its pixel size); `presence` 0…1.
  function draw(ctx, geometry, presence, dpr = 1) {
    const now = performance.now() / 1000
    const dt = Math.min(0.1, Math.max(0.001, now - (last || now)))
    last = now
    shown += ((presence > 0.3 && geometry.hand ? 1 : 0) - shown) * (1 - Math.exp(-dt * FADE))
    if (shown < 0.02) {
      hand = null
      handTarget = null
      body = bodyTarget = null
      bodyShown = 0
      for (const slot of slots) slot.box = null
      return
    }
    const h = ctx.canvas.height
    const cell = h / ROWS
    const u = Math.max(h / 540, 0.7 * dpr)
    const spots = geometry.spots ?? {}

    const looking = now - lookAt > STEP
    if (looking) {
      lookAt = now
      if (geometry.hand) handTarget = { ...geometry.hand }
      if (geometry.body) bodyTarget = { ...geometry.body }
    }
    const ease = 1 - Math.exp(-dt * FOLLOW)
    hand = follow(hand, handTarget, ease)
    body = follow(body, bodyTarget, ease)
    bodyShown += ((geometry.body ? 1 : 0) - bodyShown) * (1 - Math.exp(-dt * FADE))

    ctx.save()
    ctx.globalAlpha = shown
    ctx.lineJoin = 'miter'

    for (const slot of slots) {
      const { kind } = slot
      if (!slot.box && now >= slot.next && hand) {
        const at = place(spots, cell, now)
        slot.box = { kind, ...at, w: Math.round(between(kind.width)), h: Math.round(between(kind.height)), born: now, until: now + between(kind.life), x: 0, y: 0, lookAt: 0, ok: false }
      }
      const box = slot.box
      if (!box) continue
      if (now >= box.lookAt) {
        // where its thing is now, snapped to the grid: it steps, like a tracker
        box.lookAt = now + STEP
        const base = box.anchor === 'hand' ? (hand && [hand.x + hand.w / 2, hand.y + hand.h / 2]) : spots[box.anchor]
        box.ok = !!base
        if (base) {
          box.x = Math.round((base[0] + box.ox * cell) / cell - box.w / 2) * cell
          box.y = Math.round((base[1] + box.oy * cell) / cell - box.h / 2) * cell
        }
      }
      if (!box.ok || now > box.until) {
        slot.box = null
        slot.next = now + between(PAUSE)
        continue
      }
      const age = now - box.born
      if (age < BLINK * 4 && Math.floor(age / BLINK) % 2) continue
      drawBox(ctx, box.x, box.y, box.w * cell, box.h * cell, kind, u)
    }

    // the big boxes on top
    if (hand) big(ctx, hand, u, dpr)
    if (body && bodyShown > 0.02) {
      ctx.globalAlpha = shown * bodyShown
      big(ctx, body, u, dpr)
    }
    ctx.restore()
  }

  return { draw }
}

function big(ctx, b, u, dpr) {
  const line = Math.max(1.5 * dpr, 2 * u)
  const corner = Math.max(4 * dpr, b.w * 0.056)
  ctx.lineWidth = line
  ctx.strokeStyle = `rgba(${COLOR}, 0.95)`
  ctx.strokeRect(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5, Math.round(b.w), Math.round(b.h))
  ctx.fillStyle = `rgba(${COLOR}, 1)`
  for (const [cx, cy] of [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ]) {
    ctx.fillRect(Math.round(cx - corner / 2), Math.round(cy - corner / 2), Math.round(corner), Math.round(corner))
  }
}

function follow(current, target, k) {
  if (!target) return null
  if (!current) return { ...target }
  return {
    x: current.x + (target.x - current.x) * k,
    y: current.y + (target.y - current.y) * k,
    w: current.w + (target.w - current.w) * k,
    h: current.h + (target.h - current.h) * k,
  }
}
