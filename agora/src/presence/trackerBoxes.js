// The boxes a computer draws around what it recognises, over a camera view
// (Figma BAP - Design, "Camera" 1003:63403), made like the particles'
// tracker (particles/render/tracker.js and its drawBox):
//
//   hand       → the only big box: white, a square on each corner, round the
//                active hand (none while there's no hand in view)
//   small and medium boxes → a few tiny detections like the particles' ones:
//                a thin box with a tag, the medium ones a dot in the middle.
//                Some gather along the edges of the hand's box; the others sit
//                on the person: the face, ears, shoulders, elbows, hips.
//
// They look the way a tracker does: positions snap to a grid, a few times a
// second; boxes live a while, flicker in, and look for something new after a
// pause. Sizes are in grid cells of the tile (as the particles' are in cells
// of the screen). `draw` is called by figure.js after the figure.

import { drawBox } from '../particles/render/tracker'
import { ROWS } from '../particles/render/swarm'

const COLOR = '225, 238, 255'
const STEP = 0.1 // how often boxes look where their thing is (s)
const FOLLOW = 9 // how fast the big boxes ease to it (1/s)
const FADE = 4 // fade in and out (1/s)
const BLINK = 0.06 // a new box flickers on
const PAUSE = [0.4, 2] // before a lost box looks for something new
const SPACE = 11 // cells: no two boxes closer than this, so they spread out
const ELSEWHERE = 0.65 // chance that a box sits on the person instead of the hand's box (always, with no hand)
const WEIGHT = { hand: 1 } // the big boxes the small ones gather at

// Like the particles', but few: sizes in cells, times in seconds.
const KINDS = {
  medium: { count: 4, width: [5, 9], height: [6, 10], life: [2.5, 5], fits: true, alpha: 0.75 },
  small: { count: 10, width: [2, 3], height: [2, 4], life: [1.5, 3.5], fits: false, alpha: 0.9 },
}

const rand = (a, b) => a + Math.random() * (b - a)
const between = ([a, b]) => rand(a, b)
const IDS = ['hand']

export function createTrackerBoxes() {
  // each big box: eased rect, the latest target, how much of it shows (0…1)
  const big_ = Object.fromEntries(IDS.map((id) => [id, { rect: null, target: null, vis: 0 }]))
  let lookAt = 0
  let last = 0
  let shown = 0
  const slots = Object.values(KINDS).flatMap((kind) => Array.from({ length: kind.count }, () => ({ kind, box: null, next: rand(0, 2) })))
  // Spots on the big boxes' edges that the small boxes gather at.
  const clusters = Array.from({ length: 3 }, () => ({ id: null, side: 'L', t: 0.5, until: 0 }))

  const present = () => IDS.filter((id) => big_[id].rect && big_[id].vis > 0.5)

  function roll(c, now) {
    const ids = present()
    const total = ids.reduce((sum, id) => sum + WEIGHT[id], 0)
    let pick = Math.random() * total
    c.id = ids.find((id) => (pick -= WEIGHT[id]) <= 0) ?? ids[0] ?? null
    const r = Math.random()
    c.side = r < 0.38 ? 'L' : r < 0.76 ? 'R' : r < 0.88 ? 'T' : 'B'
    c.t = rand(0.1, 0.9)
    c.until = now + rand(3, 7)
  }

  // Where a new box goes: { anchor: a big box's id | a point index, ox, oy }
  // with the offset in cells from the box's centre (or the point). Nearly all
  // of them straddle a big box's edge at one of the clusters.
  function place(spots, cell, now) {
    const used = new Set(slots.map((slot) => slot.box?.anchor))
    const free = Object.keys(spots).filter((i) => !used.has(i))
    const indices = free.length ? free : Object.keys(spots)
    if (indices.length && (!present().length || Math.random() < ELSEWHERE)) {
      return { anchor: indices[Math.floor(Math.random() * indices.length)], ox: rand(-7, 7), oy: rand(-7, 7) }
    }
    const c = clusters[Math.floor(Math.random() * clusters.length)]
    if (now > c.until || !c.id || !big_[c.id].rect || big_[c.id].vis < 0.5) roll(c, now)
    if (!c.id) return null
    const { rect } = big_[c.id]
    const w = rect.w / cell
    const h = rect.h / cell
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
    return { anchor: c.id, ox: ox + rand(-3, 3), oy: oy + rand(-3, 3) }
  }

  // Where a placement's anchor is now (a big box's centre or a point), px.
  function centreOf(at, spots) {
    const b = big_[at.anchor]
    if (b) return b.vis > 0.5 && b.rect ? [b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2] : null
    return spots[at.anchor] ?? null
  }

  // geometry: { hand: {x, y, w, h} | null, spots: { index: [x, y] } }
  // in px. Draws on ctx (the tile's, at its pixel size); `presence` 0…1.
  function draw(ctx, geometry, presence, dpr = 1) {
    const now = performance.now() / 1000
    const dt = Math.min(0.1, Math.max(0.001, now - (last || now)))
    last = now
    shown += ((presence > 0.3 ? 1 : 0) - shown) * (1 - Math.exp(-dt * FADE))
    if (shown < 0.02) {
      for (const id of IDS) Object.assign(big_[id], { rect: null, target: null, vis: 0 })
      for (const slot of slots) slot.box = null
      return
    }
    const h = ctx.canvas.height
    const cell = h / ROWS
    const u = Math.max(h / 540, 0.7 * dpr)
    const spots = geometry.spots ?? {}

    const looking = now - lookAt > STEP
    if (looking) lookAt = now
    const ease = 1 - Math.exp(-dt * FOLLOW)
    for (const id of IDS) {
      const b = big_[id]
      if (looking && geometry[id]) b.target = { ...geometry[id] }
      b.rect = follow(b.rect, b.target, ease)
      b.vis += ((geometry[id] ? 1 : 0) - b.vis) * (1 - Math.exp(-dt * FADE))
    }

    ctx.save()
    ctx.globalAlpha = shown
    ctx.lineJoin = 'miter'

    for (const slot of slots) {
      const { kind } = slot
      if (!slot.box && now >= slot.next) {
        // a few tries for a spot with room round it
        let at = null
        for (let tries = 0; tries < 8 && !at; tries++) {
          const candidate = place(spots, cell, now)
          const base = candidate && centreOf(candidate, spots)
          if (!base) continue
          const [cx, cy] = [base[0] + candidate.ox * cell, base[1] + candidate.oy * cell]
          const crowded = slots.some((other) => other.box?.ok && Math.hypot(other.box.x + (other.box.w * cell) / 2 - cx, other.box.y + (other.box.h * cell) / 2 - cy) < SPACE * cell)
          if (!crowded) at = candidate
        }
        if (at) slot.box = { kind, ...at, w: Math.round(between(kind.width)), h: Math.round(between(kind.height)), born: now, until: now + between(kind.life), x: 0, y: 0, lookAt: 0, ok: false }
        else slot.next = now + between(PAUSE)
      }
      const box = slot.box
      if (!box) continue
      if (now >= box.lookAt) {
        // where its thing is now, snapped to the grid: it steps, like a tracker
        box.lookAt = now + STEP
        const b = big_[box.anchor]
        const base = b ? b.vis > 0.5 && b.rect && [b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2] : spots[box.anchor]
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
    for (const id of IDS) {
      const b = big_[id]
      if (!b.rect || b.vis < 0.02) continue
      ctx.globalAlpha = shown * b.vis
      big(ctx, b.rect, u, dpr)
    }
    ctx.restore()
  }

  return { draw }
}

function big(ctx, b, u, dpr) {
  const line = Math.max(1.5 * dpr, 2 * u)
  const corner = Math.max(4 * dpr, Math.min(b.w, b.h) * 0.06)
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
