// A material comes in or goes out (Figma, BAP - Design, "Process" 813:2), over
// the whole screen but under the camera tiles. A scanner's screen: the room
// goes dark under scan lines, and in the middle the material loads in pixels.
//
// The centre piece: two frames. The solid one is where the material lands;
// the dashed one, up and to the right (towards the other hall's camera), is
// the scanner window it comes through. The material builds in 12 px pixels
// from the top-right corner to the bottom-left one; inside the dashed window
// a pixel is the material's own colour, outside it only a dim, loose ghost,
// and a cloud of dim pixels runs ahead of the front. Near the end the dashed
// window slides onto the solid frame, everything lights up, it locks, and the
// pixels resolve into the real material.
//
//   in   "Material received": it loads, 0 → 100 %
//   out  "Material sent": the same backwards. The material breaks into pixels,
//        the window slides off towards the camera and takes it with it.
//
// Around it, the HUD of the design: axis numbers, a load percentage on the
// right, the material's specs on the left (typed in), the round, a clock, a
// radar in the corner. Under it all, bands of light and glitches (glitch.js).
//
// Animated with GSAP. One `state` is tweened; the pixels are drawn from it on a
// canvas every tick. It follows the real time since `startedAt`
// (performance.now()), not GSAP's own, which falls behind when the screen is
// busy: the particles screen sweeps along (config/laser.js).
// Sizes as in the design (1080p), in rem (see index.css).

import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { LASER, LEAD, SWEEP, landsAt, sweepEase } from '../config/laser'
import { CATEGORIES_BY_ID } from '../config/categories'
import { MATERIALS_BY_ID } from '../config/materials'
import { materialPixels } from '../textures/pixels'
import { COLORS as PARTICLE_COLORS } from '../particles/render/canvas'
import { KINDS, drawBox } from '../particles/render/tracker'
import { drawGlitch, glitchPower, glitchShift } from './glitch'
import { swatchStyle } from './swatch'
import { SLAB, SLAB_H, SLAB_W } from './slab'
import { PIXEL_RATIO } from '../pixelRatio'

const CELLS = 33 // pixels along one side of the frame: 12 px each, as in the design
const CLOUD = 0.12 // how far (of the whole sweep) the loose pixels run ahead of the front, inside the frame
const FRESH = 0.04 // a pixel that just landed is still white this long (of the sweep)
const BANDS = [
  {
    line: [[0, 343], [320, 338], [480, 285], [640, 255], [880, 256], [1040, 343], [1200, 368], [1440, 375]],
    range: [0, 1450],
    spread: 50,
    count: 560,
  },
  {
    line: [[0, 861], [240, 905], [480, 859], [640, 827], [880, 745], [1040, 756], [1280, 838], [1440, 865], [1680, 812], [1840, 749], [1920, 737]],
    range: [0, 1920],
    spread: 55,
    count: 760,
  },
]
const LEVELS = 6
const FLOOR = 0.22
const DARK = 0.06
const ROWS = 108
const TRAIL = [0.12, 0.45]
// The particles' own pixels (particles/render/canvas.js): their colours, and how much of a cell they fill.
const PARTICLE = { ...PARTICLE_COLORS, size: 0.84 }
const BOXES = 9 // recognition boxes at a time, at most
// Going out, the picker's material shape (ui/slab.js, where the picker has it)
// turns into this screen's frame: MORPH seconds. The scanner's own parts come
// in around the end of it (HUD_AT).
const MORPH = 1.1
const HUD_AT = 1.3
const SLAB_AT = [715.89, 379.51] // the picker's slab, on the design's 1920 × 1080 frame (px)
const BLUE_EDGE = [-10.8032, 0] // the two edges behind it (GiveScreen.jsx)
const WHITE_EDGE = [10.8033, 4.3219]
const FRAME_BOX = [762, 307, 396, 396] // this screen's frame: from the middle of the screen
// where each of the slab's seven corners goes on the frame (its six corners, one of them twice on the right side)
const FRAME = [[0, 46], [46, 0], [396, 0], [396, 175], [396, 350], [350, 396], [0, 396]]
const SLAB_BOX = [SLAB_AT[0], SLAB_AT[1], SLAB_W, SLAB_H]
const SLAB_PX = SLAB.map(([x, y]) => [SLAB_AT[0] + x, SLAB_AT[1] + y])
const FRAME_PX = FRAME.map(([x, y]) => [FRAME_BOX[0] + x, FRAME_BOX[1] + y])
const lerp = (a, b, k) => a + (b - a) * k
const px = (v) => `${v / 16}rem`
const SCRAMBLE = '#%&*+-/0123456789<=>?ABCDEFGHIJKLMNOPQRSTUVWXYZ' // what typed text flickers through

// mode: 'in' | 'out'
export function MaterialLaser({ materialIds, mode, startedAt }) {
  const root = useRef(null)
  const materials = materialIds.map((id) => MATERIALS_BY_ID[id])
  const first = materials[0]
  const incoming = mode === 'in'
  const one = materials.length === 1

  useLayoutEffect(() => {
    const { sweep, total: end } = LASER[mode]
    const lock = sweep + SWEEP // the sweep is done: the window locks onto the frame
    const bursts = [
      [0, 0.3],
      [lock - 0.1, 0.3],
    ]
    // at: how far the material is built (0…1); pixels: how much of the pixel
    // layer shows; solid: the real material over it
    // morph / morphed: going out, the slab turning into the frame, then letting go
    const state = {
      at: incoming ? 0 : 1,
      pixels: 0,
      solid: 0,
      morph: 0,
      morphed: 1,
    }
    const $ = (selector) => root.current.querySelector(selector)
    const canvas = $('.laser__pixels')
    const grid = makeGrid(materials)
    const glitch = $('.laser__glitch')
    const drift = $('.laser__drift')
    const stage = $('.laser__stage')
    const solid = $('.laser__solid')
    const morph = $('.laser__morph')
    const morphFill = $('.laser__morph-fill')
    const morphPolygons = morph ? [...morph.querySelectorAll('polygon')] : []
    // Typed text: the scrambled characters settle left to right, from `at` (s) on.
    const typed = [...root.current.querySelectorAll('[data-type]')].map((el) => ({
      el,
      text: el.dataset.type,
      at: Number(el.dataset.at),
      shown: null,
    }))

    const nameBox = $('.laser__name')
    const fitName = () => {
      nameBox.style.width = ''
      const range = document.createRange()
      range.selectNodeContents($('.laser__size'))
      const widest = Math.max(...[...range.getClientRects()].map((r) => r.width))
      if (widest > 0) nameBox.style.width = `${(Math.ceil(widest) + 2) / parseFloat(getComputedStyle(document.documentElement).fontSize)}rem`
    }
    fitName()
    document.fonts.load('2rem Michroma').then(fitName)
    document.fonts.addEventListener('loadingdone', fitName)

    let tl
    const draw = () => {
      const t = (performance.now() - startedAt) / 1000
      tl.time(Math.min(t, tl.duration()))

      solid.style.opacity = state.solid
      if (morph) drawMorph(morph, morphFill, morphPolygons, state)
      drawPixels(canvas, grid, state, t, t > sweep - LEAD && t < lock)
      drawDrift(drift, t)

      for (const item of typed) {
        const text = scramble(item.text, (t - item.at) / 0.6, t)
        if (text !== item.shown) item.el.textContent = item.shown = text
      }

      const power = glitchPower(bursts, t)
      drawGlitch(glitch, t, power, { streaks: false }) // the two streaks are on every screen (GlitchLines.jsx)
      stage.style.transform = glitchShift(t, power).transform
    }

    const ctx = gsap.context((self) => {
      const q = self.selector
      tl = gsap.timeline({ paused: true })

      const o = incoming ? 0 : HUD_AT // when this screen's own parts come in
      if (incoming) tl.from(root.current, { opacity: 0, duration: 0.25, ease: 'power1.out' }, 0)
      // going out the picker is still under it: the screen darkens over it, slowly
      else tl.from(q('.laser__veil'), { opacity: 0, duration: MORPH * 0.8, ease: 'sine.inOut' }, 0)
      tl.from(q('.laser__band'), { scaleX: 0, duration: 0.5, ease: 'expo.out', stagger: 0.07 }, o * 0.4)
      tl.from(q('.laser__drift'), { opacity: 0, duration: 1.4, ease: 'power1.out' }, 0.2 + o * 0.4)
      // the bands of light drift up and down, each its own way, from their place in the design
      const roll = (band, stops, duration) =>
        gsap.to(q(band), { keyframes: { y: [0, ...stops, 0].map((part) => part * root.current.clientHeight), easeEach: 'sine.inOut', ease: 'none' }, ease: 'none', duration, repeat: -1 })
      roll('.laser__band--line', [-0.4, 0.32], 5)
      roll('.laser__band--wide', [0.45, -0.2], 7)

      // The frames draw themselves, where they stay.
      if (incoming) tl.fromTo(q('.laser__frame path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, 0.15)
      tl.from(q('.laser__window'), { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0.2 + o)
      tl.from(q('.laser__hud'), { opacity: 0, y: 8, duration: 0.4, ease: 'power2.out', stagger: 0.08 }, 0.2 + o)

      if (!incoming) {
        // The slab's corners move to the frame's, its two edges behind it come
        // together with it. Then the handover, in this order so nothing dips:
        // the real material comes in underneath, the frame with it, and only
        // when both are fully there does the slab's drawing let go.
        tl.to(state, { morph: 1, duration: MORPH, ease: 'power2.inOut' }, 0)
        tl.to(state, { solid: 1, duration: 0.3, ease: 'sine.inOut' }, MORPH - 0.3)
        tl.from(q('.laser__frame'), { opacity: 0, duration: 0.3, ease: 'sine.inOut' }, MORPH - 0.2)
        tl.to(state, { morphed: 0, duration: 0.4, ease: 'sine.inOut' }, MORPH + 0.15)
      }

      // Going out, the real material breaks into its pixels first.
      if (!incoming) tl.to(state, { solid: 0, duration: 0.4, ease: 'power1.in' }, sweep - LEAD - 0.4)
      tl.to(state, { pixels: 1, duration: LEAD, ease: 'power2.out' }, sweep - LEAD)
      tl.to(state, { at: incoming ? 1 : 0, duration: SWEEP, ease: sweepEase }, sweep)

      if (incoming) {
        // Locked: the frame flashes, the pixels resolve into the material.
        tl.fromTo(q('.laser__frame'), { filter: 'drop-shadow(0 0 0 #9ec5ff)' }, { filter: 'drop-shadow(0 0 1.25rem #9ec5ff)', duration: 0.15, yoyo: true, repeat: 1, ease: 'power1.out' }, lock)
        tl.to(state, { solid: 1, duration: 0.6, ease: 'power1.inOut' }, lock + 0.2)
        tl.to(state, { pixels: 0, duration: 0.3, ease: 'power1.in' }, lock + 0.6)
      } else {
        // Gone: the frames fade, the frame empties.
        tl.to(q('.laser__window'), { opacity: 0, duration: 0.5, ease: 'power1.in' }, lock + 0.2)
        tl.to(state, { pixels: 0, duration: 0.3, ease: 'power1.in' }, lock)
      }

      // The pixels drifting across carry on into the next screen (GiveScreen.jsx's Sent,
      // which draws the same ones): going out only the rest of this screen lets go.
      if (incoming) tl.to(root.current, { opacity: 0, duration: 0.5, ease: 'power1.in' }, end - 0.5)
      else tl.to(q('.laser__veil, .laser__band, .laser__glitch, .laser__stage, .laser__hud'), { opacity: 0, duration: 0.5, ease: 'power1.in' }, end - 0.5)
    }, root)

    draw()
    gsap.ticker.add(draw)
    return () => {
      gsap.ticker.remove(draw)
      document.fonts.removeEventListener('loadingdone', fitName)
      ctx.revert()
    }
    // plays once: a new turn is a new animation (keyed by the parent)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const title = `${one ? 'Material' : 'Materials'} ${incoming ? 'received' : 'sent'}`
  const specs = [
    ['Category', CATEGORIES_BY_ID[first.category]?.label ?? first.category],
    ['Family', first.family],
    ['Color', first.row.color],
    ['Pattern', `${fmt(first.tileSize)} m`],
  ]
  // The type-on HUD: each line a bit later than the one before.
  const family = first.family.charAt(0).toUpperCase() + first.family.slice(1)
  const maker = `${CATEGORIES_BY_ID[first.category]?.label ?? first.category} • ${family}`
  const at = incoming ? 0 : HUD_AT
  const type = (text, at, upper = true) => ({ 'data-type': upper ? text.toUpperCase() : text, 'data-at': at })

  return (
    <div className={`laser laser--${mode}`} role="status" aria-label={`${title}: ${materials.map((m) => m.label).join(', ')}`} ref={root}>
      <span className="laser__veil" />
      <span className="laser__band laser__band--wide" />
      <span className="laser__band laser__band--line" />
      <canvas className="laser__drift" aria-hidden="true" />
      <canvas className="laser__glitch" aria-hidden="true" />

      <strong className="laser__title laser__hud" aria-hidden="true">
        {title}
      </strong>

      <div className="laser__stage" aria-hidden="true">
        <div className="laser__specs laser__hud" aria-hidden="true">
          <p className="laser__name">
            <span className="laser__size">{first.label}</span>
            <span {...type(first.label, 0.4 + at, false)} />
          </p>
          <p className="laser__line" data-full={maker}>
            <span {...type(maker, 0.5 + at, false)} />
          </p>
          <dl>
            {specs.map(([label, value], i) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd {...type(String(value), 0.55 + at + i * 0.12)} />
              </div>
            ))}
          </dl>
        </div>
        <svg className="laser__trace laser__hud" viewBox="0 0 101.29 22" aria-hidden="true">
          <path d="M0 0 L35.34 0 L101.29 22" />
          <rect x="-3.5" y="-3" width="6" height="6" />
          <rect x="97.29" y="18" width="8" height="8" />
        </svg>
        <canvas className="laser__pixels" />
        <div className="laser__solid">
          {materials.map((m) => (
            <span key={m.id} style={swatchStyle(m)} />
          ))}
        </div>
        <svg className="laser__frame laser__frame--solid" viewBox="0 0 396 396">
          <path d="M 46 0 L 396 0 L 396 350 L 350 396 L 0 396 L 0 46 Z" pathLength="1" />
        </svg>
        <div className="laser__window">
          <svg viewBox="0 0 460 460">
            <path className="laser__window-faint" d="M 71 16 L 444 16 L 444 389 L 389 444 L 16 444 L 16 71 Z" />
            <path className="laser__window-dash" d="M 65 0 L 460 0 L 460 395 L 395 460 L 0 460 L 0 65 Z" />
          </svg>
        </div>
      </div>

      {!incoming && (
        <div className="laser__morph" aria-hidden="true">
          <svg viewBox="0 0 1920 1080">
            <polygon data-edge="blue" fill="#1A8CFF" fillOpacity="0.5" stroke="#1A8CFF" strokeWidth="1.4" />
            <polygon data-edge="white" fill="white" fillOpacity="0.25" stroke="white" strokeWidth="1.4" />
          </svg>
          <i className="laser__morph-fill" style={swatchStyle(first)} />
          <svg viewBox="0 0 1920 1080">
            <polygon data-edge="own" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.496" />
          </svg>
        </div>
      )}
    </div>
  )
}

// The slab as it turns into the frame (state.morph 0 → 1), all in px of the
// design's frame: its corners, its two edges closing up on it, its texture.
function drawMorph(morph, fill, polygons, { morph: k, morphed }) {
  morph.style.opacity = morphed
  const pts = SLAB_PX.map(([x, y], i) => [lerp(x, FRAME_PX[i][0], k), lerp(y, FRAME_PX[i][1], k)])
  const box = SLAB_BOX.map((v, i) => lerp(v, FRAME_BOX[i], k))
  Object.assign(fill.style, { left: px(box[0]), top: px(box[1]), width: px(box[2]), height: px(box[3]) })
  fill.style.clipPath = `polygon(${pts.map(([x, y]) => `${px(x - box[0])} ${px(y - box[1])}`).join(', ')})`
  for (const polygon of polygons) {
    const edge = polygon.dataset.edge
    const [dx, dy] = edge === 'blue' ? BLUE_EDGE : edge === 'white' ? WHITE_EDGE : [0, 0]
    polygon.setAttribute('points', pts.map(([x, y]) => `${x + dx * (1 - k)},${y + dy * (1 - k)}`).join(' '))
    if (edge !== 'own') polygon.style.opacity = (edge === 'blue' ? 0.9 : 0.7) * (1 - k)
  }
}

// The drifting pixels alone, on the same clock as the scanner's: they go on
// exactly where it left them.
export function Drift({ startedAt }) {
  const canvas = useRef(null)
  useLayoutEffect(() => {
    const draw = () => drawDrift(canvas.current, (performance.now() - startedAt) / 1000)
    draw()
    gsap.ticker.add(draw)
    return () => gsap.ticker.remove(draw)
  }, [startedAt])
  return <canvas className="laser__drift" ref={canvas} aria-hidden="true" />
}

const fmt = (n) => (Math.round((n ?? 0) * 100) / 100).toString()
const particle = (blue, lit, gain = 1) => rgb(blue ? PARTICLE.blue : PARTICLE.white, (FLOOR + (1 - FLOOR) * lit) * (blue ? 0.85 : 1) * gain)

// The same number (0…1) for the same inputs, every frame.
const chance = (a, b, salt) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453
  return n - Math.floor(n)
}

const bandY = (line, x) => {
  for (let i = 1; i < line.length; i++) {
    if (x <= line[i][0] || i === line.length - 1) {
      const [x0, y0] = line[i - 1]
      const [x1, y1] = line[i]
      return y0 + ((y1 - y0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0))))
    }
  }
  return line[0][1]
}

function makeDrift() {
  const specks = []
  BANDS.forEach(({ line, range, spread, count }, band) => {
    for (let i = 0; i < count; i++) {
      specks.push({
        line,
        from: range[0],
        to: range[1],
        start: (range[1] - range[0]) * chance(i, band, 11),
        speed: 14 + chance(i, band, 18) * 20,
        off: (chance(i, band, 12) + chance(i, band, 13) + chance(i, band, 14) - 1.5) * spread,
        lit: 0.3 + 0.7 * chance(i, band, 17) ** 0.7,
        period: 3 + chance(i, band, 19) * 3,
        phase: chance(i, band, 20) * 6.28,
        sway: 3 + chance(i, band, 21) * 5,
      })
    }
  })
  return specks
}

// `text` typing itself in: progress 0…1 of it is settled, the rest flickers.
// Nothing before it starts.
function scramble(text, progress, t) {
  if (progress <= 0) return ''
  if (progress >= 1) return text
  const settled = Math.floor(text.length * progress)
  const step = Math.floor(t / 0.05)
  let out = text.slice(0, settled)
  for (let i = settled; i < Math.min(text.length, settled + 4); i++) {
    out += text[i] === ' ' ? ' ' : SCRAMBLE[Math.floor(chance(i, step, 3) * SCRAMBLE.length)]
  }
  return out
}

// Every pixel of the frame: its colour (the material's texture, very small;
// with several materials each gets its own columns) and the moment of the
// sweep it lands at (0…1): the front both screens share (config/laser.js),
// from the bottom-left corner to the top-right one, with a ragged edge.
function makeGrid(materials) {
  const colours = materials.map((material) => materialPixels(material, CELLS))
  const cells = []
  for (let row = 0; row < CELLS; row++) {
    for (let col = 0; col < CELLS; col++) {
      const colour = colours[Math.floor((col * colours.length) / CELLS)](col, row)
      cells.push({
        col,
        row,
        // each pixel a touch lighter or darker, a mosaic as in the design
        rgb: colour.map((v) => Math.min(255, v * (0.86 + chance(col, row, 4) * 0.28))),
        lands: (1 - landsAt(col / (CELLS - 1), row / (CELLS - 1))) * 0.95 + chance(col, row, 1) * 0.05,
        loose: chance(col, row, 2), // which pixels the ghost and the cloud keep
      })
    }
  }
  return cells
}

const rgb = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

// The pixels for `state`. The particles' language (particles/render/canvas.js):
// right ahead of the front a few loose pixels, white and blue, inside the frame;
// landed, the material itself (white for a moment, as it lands). While it
// loads, the particles' recognition boxes look at it (particles/render/tracker.js).
function drawPixels(canvas, cells, { at, pixels }, t, scanning) {
  const w = Math.round(canvas.clientWidth * PIXEL_RATIO)
  const h = Math.round(canvas.clientHeight * PIXEL_RATIO)
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!pixels || !w) return
  ctx.globalAlpha = pixels
  const cell = w / CELLS
  const loaded = (c) => c.lands <= at

  for (const { col, row, rgb: colour, lands, loose } of cells) {
    const ahead = lands - at // > 0: not landed yet
    let fill
    let s = cell
    let x = col * cell
    let y = row * cell
    if (ahead <= 0) {
      const fresh = -ahead < FRESH ? 1 + ahead / FRESH : 0
      fill = rgb(mix(colour, PARTICLE.white, fresh * 0.7))
    } else if (ahead < CLOUD && loose < 0.7 * (1 - ahead / CLOUD)) {
      const lit = Math.ceil(chance(col, row, 8) * LEVELS) / LEVELS
      s = cell * 0.84 * (0.45 + 0.55 * lit)
      x += (cell - s) / 2
      y += (cell - s) / 2
      fill = particle(chance(col, row, 9) < 0.35, lit)
    } else continue
    ctx.fillStyle = fill
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(s), Math.ceil(s))
  }

  if (scanning) drawBoxes(ctx, cells, loaded, cell, w / 396, t)
  ctx.globalAlpha = 1
}

let specks = null
const field = { cols: 0, rows: 0, white: null, blue: null, t: 0 }
const driftPaths = { white: [], blue: [] }

function drawDrift(canvas, t) {
  const w = Math.round(canvas.clientWidth * PIXEL_RATIO)
  const h = Math.round(canvas.clientHeight * PIXEL_RATIO)
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!w) return
  specks ??= makeDrift()
  // The bands are drawn on the design's 1920 × 1080 frame, in the middle of
  // the screen, whatever its shape: u = one frame px, the pixels' grid starts at the screen's corner.
  const u = Math.min(w / 1920, h / 1080)
  const ox = (w - 1920 * u) / 2
  const oy = (h - 1080 * u) / 2
  const cell = (u * 1080) / ROWS
  const cols = Math.ceil(w / cell) + 1
  const rows = Math.ceil(h / cell) + 1
  if (field.cols !== cols || field.rows !== rows) Object.assign(field, { cols, rows, white: new Float32Array(cols * rows), blue: new Float32Array(cols * rows) })
  const dt = Math.min(0.1, Math.max(0, t - field.t))
  field.t = t
  for (let i = 0; i < field.white.length; i++) {
    field.white[i] = Math.max(0, field.white[i] - dt / TRAIL[0])
    field.blue[i] = Math.max(0, field.blue[i] - dt / TRAIL[1])
  }

  for (const p of specks) {
    const span = p.to - p.from
    const along = (((p.start + p.speed * 0.7 * t) % span) + span) % span
    const x = p.from + along
    const edge = Math.min(1, along / 160, (span - along) / 160)
    const y = bandY(p.line, x) + p.off + Math.sin(t / p.period + p.phase) * p.sway
    const col = Math.floor((ox + x * u) / cell)
    const row = Math.floor((oy + y * u) / cell)
    if (row < 0 || row >= rows || col < 0 || col >= cols) continue
    const i = row * cols + col
    if (p.lit > 0.8) field.white[i] = Math.max(field.white[i], p.lit * edge)
    field.blue[i] = Math.max(field.blue[i], p.lit * edge * 0.9)
  }

  for (let l = 0; l <= LEVELS; l++) {
    driftPaths.white[l] = new Path2D()
    driftPaths.blue[l] = new Path2D()
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col
      const white = field.white[i]
      const blue = field.blue[i]
      if (white < DARK && blue < DARK) continue
      const lit = Math.min(1, Math.max(white, blue))
      const size = cell * 0.84 * (0.45 + 0.55 * lit)
      const gap = (cell - size) / 2
      driftPaths[white > 0.4 && white >= blue * 0.6 ? 'white' : 'blue'][Math.ceil(lit * LEVELS)].rect(col * cell + gap, row * cell + gap, size, size)
    }
  }
  ctx.globalAlpha = 0.27
  for (const color of ['blue', 'white']) {
    for (let l = 1; l <= LEVELS; l++) {
      ctx.fillStyle = rgb(PARTICLE[color], (FLOOR + (1 - FLOOR) * (l / LEVELS)) * (color === 'blue' ? 0.85 : 1))
      ctx.fill(driftPaths[color][l])
    }
  }
}

// A few recognition boxes on the material as it loads, the particles' small
// and medium ones: each stays a moment on a loaded pixel, then looks again.
function drawBoxes(ctx, cells, loaded, cell, u, t) {
  for (let n = 0; n < BOXES; n++) {
    const medium = n >= BOXES - 3
    const life = 0.35 + chance(n, 0, 5) * 0.5
    const step = Math.floor(t / life + chance(n, 1, 5))
    const pick = cells[Math.floor(chance(n, step, 6) * cells.length)]
    if (!loaded(pick)) continue
    const age = t - (step - chance(n, 1, 5)) * life
    if (age < 0.24 && Math.floor(age / 0.06) % 2) continue // it flickers on, as theirs do
    const size = medium ? 3 + Math.floor(chance(n, step, 7) * 3) : 1 + Math.floor(chance(n, step, 7) * 2)
    const kind = medium ? KINDS.medium : KINDS.small
    drawBox(ctx, (pick.col - Math.floor(size / 2)) * cell, (pick.row - Math.floor(size / 2)) * cell, size * cell, size * cell, kind, u)
  }
}
