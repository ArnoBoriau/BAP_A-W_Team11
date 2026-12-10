// The background of the waiting scenes (Figma, BAP - Design, "6. Transition
// to the other interface"): small constellations drifting across the dark
// screen. White dots joined in short chains by thin curved blue lines
// (#3b5be0 at 85%, 1.1 px, as in the design); some clusters sit further back,
// smaller and grey. Nothing reacts to the pointer.
//
// The mood comes from a material: the same five characteristics the
// particles screens use (particles/data/characteristics.js), read from the
// material that was placed last (`materialId`; none yet: a calm default).
//
//   density       how many clusters, how far their dots reach
//   structure     how a cluster hangs together: a line, a grid, a weave,
//                 branches, a tight knot, or loose fragments
//   character     curved or straight lines, round or square dots, how much they sway
//   movement      how fast they drift; flowing: all one way; rhythmic: in a
//                 beat; expanding: clusters swell; dispersing: away from the middle
//   transparency  fainter, glowing, or hollow dots
//
// One canvas, drawn in a requestAnimationFrame loop outside React; it only
// runs while `active`.

import { useEffect, useRef } from 'react'
import { particleMaterial } from '../particles/catalogue'
import { findVersion } from '../particles/data/materials'
import { toSettings } from '../particles/data/characteristics'
import { PIXEL_RATIO } from '../pixelRatio'

const LINE = 'rgba(59, 91, 224, 0.85)'
const CLUSTERS = 46 // on a 1920 × 1080 screen at the default density; scales with the area
const DRIFT = 9 // px per second at 1080p, at the default speed
const FADE_IN = 1.2 // seconds

// Before anything is placed: loose, softly curved, slowly drifting.
const CALM = { count: 0.7, gap: 0.5, structure: 'branching', curve: 0.6, round: 1, wobble: 0.5, speed: 0.35, drift: 0.2, pulse: 0, grow: 0, spread: 0, opacity: 1, glow: 0, outline: 0 }

// A game material → the numbers the particles engine would use for it.
function moodOf(materialId) {
  if (!materialId) return CALM
  const found = findVersion(particleMaterial(materialId))
  return found ? { ...CALM, ...toSettings(found.version.tags) } : CALM
}

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// Where the next dot goes from the one it hangs on, per structure: an angle
// and how many dots a cluster has.
const SHAPES = {
  linear: { size: [3, 6], angle: (c) => c.heading + rand(-0.25, 0.25), from: (nodes) => nodes[nodes.length - 1] },
  modular: { size: [3, 6], angle: () => (pick([0, 1, 2, 3]) * Math.PI) / 2, from: (nodes) => pick(nodes) },
  woven: { size: [4, 7], angle: (c, i) => c.heading + (i % 2 ? 1 : -1) * 1.05, from: (nodes) => nodes[nodes.length - 1] },
  branching: { size: [2, 7], angle: () => rand(0, Math.PI * 2), from: (nodes) => pick(nodes) },
  monolithic: { size: [5, 8], angle: () => rand(0, Math.PI * 2), from: (nodes) => pick(nodes), reach: 0.5 },
  fragmented: { size: [1, 3], angle: () => rand(0, Math.PI * 2), from: (nodes) => pick(nodes), reach: 0.7 },
}

function makeCluster(w, h, scale, mood, flow) {
  const shape = SHAPES[mood.structure] ?? SHAPES.branching
  const far = Math.random() < 0.3
  const count = Math.random() < 0.15 ? 1 : Math.floor(rand(shape.size[0], shape.size[1] + 1))
  const reach = rand(40, 110) * (0.6 + mood.gap) * (shape.reach ?? 1) * scale
  const cluster = { heading: rand(0, Math.PI * 2) }
  const nodes = []
  for (let i = 0; i < count; i++) {
    const from = i === 0 ? null : shape.from(nodes)
    const angle = shape.angle(cluster, i)
    const step = (mood.structure === 'modular' ? 0.7 : rand(0.35, 1)) * reach
    nodes.push({
      x: from ? from.x + Math.cos(angle) * step : 0,
      y: from ? from.y + Math.sin(angle) * step : 0,
      r: (Math.random() < 0.2 ? rand(3, 4.2) : rand(1.4, 2.4)) * scale * (far ? 0.7 : 1),
      link: from ? nodes.indexOf(from) : -1,
      // how far the line bows out (a share of its length): straight for geometric materials
      bend: rand(-1, 1) * (0.04 + 0.42 * mood.curve),
      phase: rand(0, Math.PI * 2),
      sway: rand(2, 6) * (0.3 + 1.2 * mood.wobble) * scale,
      speed: rand(0.25, 0.6) * (0.5 + mood.speed),
    })
  }
  // Flowing: everyone drifts the same way. Otherwise each its own way.
  const heading = mood.drift >= 0.6 ? flow + rand(-0.3, 0.3) : rand(0, Math.PI * 2)
  const drift = rand(0.4, 1) * DRIFT * (0.3 + 2 * mood.speed) * scale * (far ? 0.6 : 1)
  return {
    x: rand(0, w),
    y: rand(0, h),
    vx: Math.cos(heading) * drift,
    vy: Math.sin(heading) * drift,
    alpha: (far ? 0.35 : 1) * (0.5 + 0.5 * mood.opacity), // see-through: fainter, never gone
    dot: far ? '#8a8f94' : '#ffffff',
    margin: reach * 3,
    phase: rand(0, Math.PI * 2),
    nodes,
  }
}

export function Constellation({ active = true, materialId = null }) {
  const canvas = useRef(null)

  useEffect(() => {
    if (!active) return
    const mood = moodOf(materialId)
    const el = canvas.current
    const ctx = el.getContext('2d')
    const flow = Math.random() * Math.PI * 2
    let w = 0
    let h = 0
    let scale = 1
    let clusters = []

    const resize = () => {
      const dpr = PIXEL_RATIO
      w = el.clientWidth
      h = el.clientHeight
      el.width = Math.round(w * dpr)
      el.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      scale = h / 1080
      const count = Math.round((CLUSTERS * (0.4 + 0.8 * mood.count) * (w * h)) / (1920 * 1080))
      clusters = Array.from({ length: count }, () => makeCluster(w, h, scale, mood, flow))
    }
    resize()
    window.addEventListener('resize', resize)

    let raf
    let last = performance.now()
    const start = last
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const t = now / 1000
      const fade = Math.min(1, (now - start) / 1000 / FADE_IN)
      // Rhythmic: everything sways and brightens on a shared beat.
      const beat = mood.pulse ? 0.5 + 0.5 * Math.sin(t * Math.PI * 1.2) : 0
      ctx.clearRect(0, 0, w, h)
      ctx.lineWidth = 1.1 * Math.max(scale, 0.75)
      ctx.strokeStyle = LINE

      for (const c of clusters) {
        // Dispersing: a push away from the middle on top of the drift.
        let vx = c.vx
        let vy = c.vy
        if (mood.spread) {
          const dx = c.x - w / 2
          const dy = c.y - h / 2
          const d = Math.hypot(dx, dy) || 1
          vx += (dx / d) * DRIFT * scale * mood.spread
          vy += (dy / d) * DRIFT * scale * mood.spread
        }
        c.x += vx * dt
        c.y += vy * dt
        // Wrap around once fully off screen.
        if (c.x < -c.margin) c.x += w + 2 * c.margin
        else if (c.x > w + c.margin) c.x -= w + 2 * c.margin
        if (c.y < -c.margin) c.y += h + 2 * c.margin
        else if (c.y > h + c.margin) c.y -= h + 2 * c.margin

        // Expanding: the cluster slowly swells and settles.
        const size = 1 + mood.grow * 0.25 * Math.sin(t * 0.5 + c.phase)
        const points = c.nodes.map((n) => {
          const sway = n.sway * (1 + beat * mood.pulse)
          return [
            c.x + n.x * size + Math.sin(t * n.speed + n.phase) * sway,
            c.y + n.y * size + Math.cos(t * n.speed * 0.8 + n.phase) * sway,
          ]
        })
        ctx.globalAlpha = Math.min(1, c.alpha * fade * (1 + 0.25 * beat * mood.pulse))

        // The lines: a curve from each dot to the one it hangs on.
        ctx.beginPath()
        c.nodes.forEach((n, i) => {
          if (n.link < 0) return
          const [x1, y1] = points[n.link]
          const [x2, y2] = points[i]
          const bend = n.bend + Math.sin(t * n.speed * 0.6 + n.phase) * 0.12 * mood.curve
          const mx = (x1 + x2) / 2 - (y2 - y1) * bend
          const my = (y1 + y2) / 2 + (x2 - x1) * bend
          ctx.moveTo(x1, y1)
          ctx.quadraticCurveTo(mx, my, x2, y2)
        })
        ctx.stroke()

        // The dots: round or square, glowing when light comes through,
        // hollow when it's see-through.
        ctx.fillStyle = c.dot
        ctx.shadowColor = mood.glow ? 'rgba(158, 216, 255, 0.9)' : 'transparent'
        ctx.shadowBlur = mood.glow * 10 * scale
        c.nodes.forEach((n, i) => {
          const [x, y] = points[i]
          ctx.beginPath()
          if (mood.round >= 0.5) ctx.arc(x, y, n.r, 0, Math.PI * 2)
          else ctx.rect(x - n.r, y - n.r, n.r * 2, n.r * 2)
          if (mood.outline >= 0.5) {
            ctx.strokeStyle = c.dot
            ctx.stroke()
            ctx.strokeStyle = LINE
          } else ctx.fill()
        })
        ctx.shadowBlur = 0
      }
      ctx.globalAlpha = 1
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [active, materialId])

  return <canvas ref={canvas} className="constellation" aria-hidden="true" />
}
