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
import { LASER, LEAD, SWEEP, landsAt, scanTag, sweepEase } from '../config/laser'
import { CATEGORIES_BY_ID } from '../config/categories'
import { MATERIALS_BY_ID } from '../config/materials'
import { materialPixels } from '../textures/pixels'
import { COLORS as PARTICLE_COLORS } from '../particles/render/canvas'
import { KINDS, drawBox } from '../particles/render/tracker'
import { drawGlitch, glitchPower, glitchShift } from './glitch'
import { swatchStyle } from './swatch'
import { PIXEL_RATIO } from '../pixelRatio'

const CELLS = 31 // pixels along one side of the frame: 12 px each, as in the design
const CLOUD = 0.2 // how far (of the whole sweep) the loose pixels run ahead of the front
const FRESH = 0.04 // a pixel that just landed is still white this long (of the sweep)
// The particles' own pixels (particles/render/canvas.js): their colours, and how much of a cell they fill.
const PARTICLE = { ...PARTICLE_COLORS, size: 0.84 }
const BOXES = 9 // recognition boxes at a time, at most
// Where the dashed window sits, from the solid frame: 106 px right, 92 px up.
const WINDOW = { x: 105.94 / 375.2, y: -91.54 / 375.2 } // of the frame's size
const SCRAMBLE = '#%&*+-/0123456789<=>?ABCDEFGHIJKLMNOPQRSTUVWXYZ' // what typed text flickers through

// The axis numbers around the frame: [text, left, top] in px from its top-left
// corner, as in the design. `live`: shows where the front is, while it moves.
const TICKS = [
  ['0.00', 3.65, -131.3],
  ['3', -115.75, -67.3],
  ['9', 233.65, -133.3],
  ['16', 383.65, -138.3],
  ['0.25', -125.75, 49.7],
  ['0.50', -125.75, 159.7],
  ['0.75', -125.75, 269.7],
  ['1.00', -125.75, 379.7],
  ['0', 25.2, 435.9],
  ['14', 175.2, 435.9],
  ['28', 325.2, 435.9],
  ['42', 415.2, 435.9],
  ['07', 485.6, 167.7, 'col'],
  ['12', 485.6, 257.7, 'row'],
]

// mode: 'in' | 'out'
export function MaterialLaser({ materialIds, mode, startedAt, round = 1 }) {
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
    // layer shows; solid: the real material over it; fly: the dashed window's
    // extra distance, flying in or out
    const state = {
      at: incoming ? 0 : 1,
      pixels: incoming ? 0 : 1,
      solid: incoming ? 0 : 1,
      fly: incoming ? 2.2 : 0,
    }
    const $ = (selector) => root.current.querySelector(selector)
    const canvas = $('.laser__pixels')
    const grid = makeGrid(materials)
    const glitch = $('.laser__glitch')
    const stage = $('.laser__stage')
    const window_ = $('.laser__window')
    const solid = $('.laser__solid')
    const percent = $('.laser__percent')
    const tag = $('.laser__tag')
    const clock = $('.laser__clock')
    const live = {
      col: $('[data-live="col"]'),
      row: $('[data-live="row"]'),
    }
    // Typed text: the scrambled characters settle left to right, from `at` (s) on.
    const typed = [...root.current.querySelectorAll('[data-type]')].map((el) => ({
      el,
      text: el.dataset.type,
      at: Number(el.dataset.at),
      shown: null,
    }))

    let tl
    const draw = () => {
      const t = (performance.now() - startedAt) / 1000
      tl.time(Math.min(t, tl.duration()))

      const k = 1 - smoothstep(0.7, 1, state.at) // 1: the window at its place, 0: on the frame
      const shift = k + state.fly
      window_.style.transform = `translate(${WINDOW.x * shift * 100}%, ${WINDOW.y * shift * 100}%)`
      solid.style.opacity = state.solid
      drawPixels(canvas, grid, state, { x: WINDOW.x * shift, y: WINDOW.y * shift }, t, t > sweep - LEAD && t < lock)

      const loaded = Math.round((incoming ? state.at : 1 - state.at) * 100)
      percent.textContent = `${loaded}%`
      tag.textContent = scanTag(first.label, loaded / 100)
      const moving = t > sweep - LEAD && t < lock
      live.col.textContent = moving ? pad(Math.round((1 - state.at) * (CELLS - 1))) : '07'
      live.row.textContent = moving ? pad(Math.round(state.at * (CELLS - 1))) : '12'
      clock.textContent = new Date().toLocaleTimeString('en-GB')
      for (const item of typed) {
        const text = scramble(item.text, (t - item.at) / 0.6, t)
        if (text !== item.shown) item.el.textContent = item.shown = text
      }

      const power = glitchPower(bursts, t)
      drawGlitch(glitch, t, power)
      stage.style.transform = glitchShift(t, power).transform
    }

    const ctx = gsap.context((self) => {
      const q = self.selector
      tl = gsap.timeline({ paused: true })

      tl.from(root.current, { opacity: 0, duration: 0.25, ease: 'power1.out' }, 0)
      tl.from(q('.laser__band'), { scaleX: 0, duration: 0.5, ease: 'expo.out', stagger: 0.07 }, 0)
      // the bands of light drift up and down, each its own way, from their place in the design
      const roll = (band, stops, duration) =>
        gsap.to(q(band), { keyframes: { y: [0, ...stops, 0].map((part) => part * root.current.clientHeight), easeEach: 'sine.inOut', ease: 'none' }, ease: 'none', duration, repeat: -1 })
      roll('.laser__band--line', [-0.4, 0.32], 5)
      roll('.laser__band--wide', [0.45, -0.2], 7)

      // The frames draw themselves, the window flies in from the camera's side.
      tl.fromTo(q('.laser__frame rect'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, 0.15)
      tl.from(q('.laser__window'), { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0.2)
      if (incoming) tl.to(state, { fly: 0, duration: sweep - 0.3, ease: 'expo.out' }, 0.2)
      tl.from(q('.laser__tick'), { opacity: 0, duration: 0.05, stagger: { each: 0.035, from: 'random' } }, 0.35)
      tl.from(q('.laser__hud'), { opacity: 0, y: 8, duration: 0.4, ease: 'power2.out', stagger: 0.08 }, 0.2)
      tl.from(q('.laser__radar'), { opacity: 0, scale: 0.6, duration: 0.8, ease: 'expo.out' }, 0.3)

      // Going out, the real material breaks into its pixels first.
      if (!incoming) tl.to(state, { solid: 0, duration: 0.4, ease: 'power1.in' }, sweep - LEAD - 0.4)
      tl.to(state, { pixels: 1, duration: LEAD, ease: 'power2.out' }, sweep - LEAD)
      tl.to(state, { at: incoming ? 1 : 0, duration: SWEEP, ease: sweepEase }, sweep)

      if (incoming) {
        // Locked: the frame flashes, the pixels resolve into the material.
        tl.fromTo(q('.laser__frame'), { filter: 'drop-shadow(0 0 0 #9ec5ff)' }, { filter: 'drop-shadow(0 0 1.25rem #9ec5ff)', duration: 0.15, yoyo: true, repeat: 1, ease: 'power1.out' }, lock)
        tl.to(q('.laser__window'), { opacity: 0, duration: 0.4, ease: 'power1.in' }, lock + 0.1)
        tl.to(state, { solid: 1, duration: 0.6, ease: 'power1.inOut' }, lock + 0.2)
        tl.to(state, { pixels: 0, duration: 0.3, ease: 'power1.in' }, lock + 0.6)
      } else {
        // Gone: the window flies off towards the camera, the frame empties.
        tl.to(state, { fly: 2.2, duration: 0.7, ease: 'power2.in' }, lock)
        tl.to(q('.laser__window'), { opacity: 0, duration: 0.5, ease: 'power1.in' }, lock + 0.2)
        tl.to(state, { pixels: 0, duration: 0.3, ease: 'power1.in' }, lock)
      }
      tl.fromTo(q('.laser__loaded'), { opacity: 0 }, { opacity: 1, duration: 0.05, repeat: 3, yoyo: true }, lock)

      tl.to(root.current, { opacity: 0, duration: 0.5, ease: 'power1.in' }, end - 0.5)
    }, root)

    draw()
    gsap.ticker.add(draw)
    return () => {
      gsap.ticker.remove(draw)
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
    ['Tile', `${fmt(first.tileSize)}   BUMP ${fmt(first.bump)}`],
  ]
  // The type-on HUD: each line a bit later than the one before.
  const type = (text, at, upper = true) => ({ 'data-type': upper ? text.toUpperCase() : text, 'data-at': at })

  return (
    <div className={`laser laser--${mode}`} role="status" aria-label={`${title}: ${materials.map((m) => m.label).join(', ')}`} ref={root}>
      <span className="laser__band laser__band--wide" />
      <span className="laser__band laser__band--line" />
      <canvas className="laser__glitch" aria-hidden="true" />

      <div className="laser__props laser__hud" aria-hidden="true">
        {[
          ['Roughness', first.props.roughness],
          ['Metalness', first.props.metalness],
          ['Bump', first.bump],
          ['Tile', first.tileSize],
        ].map(([label, value]) => (
          <span key={label}>
            {label} <b>{fmt(value)}</b>
          </span>
        ))}
      </div>

      <header className="laser__head laser__hud" aria-hidden="true">
        <strong className="laser__title">{title}</strong>
        <span className="laser__subtitle">{materials.map((m) => `${m.label} — ${m.family} — ${CATEGORIES_BY_ID[m.category]?.label ?? m.category}`).join(' · ')}</span>
        <span className="laser__clock" />
      </header>

      <div className="laser__specs laser__hud" aria-hidden="true">
        <p className="laser__name" {...type(first.label, 0.4, false)} />
        <dl>
          {specs.map(([label, value], i) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd {...type(String(value), 0.55 + i * 0.12)} />
            </div>
          ))}
        </dl>
      </div>

      <div className="laser__caption laser__hud" aria-hidden="true">
        <span className="laser__round">{pad(round)}</span>
        <strong>
          <span>Material</span>
          <span>{incoming ? 'Received' : 'Sent'}</span>
        </strong>
        <small>
          tile {fmt(first.tileSize)} · bump {fmt(first.bump)}
          <br />
          roughness {fmt(first.props.roughness)}
        </small>
      </div>

      <Radar />

      <div className="laser__stage" aria-hidden="true">
        <canvas className="laser__pixels" />
        <div className="laser__solid">
          {materials.map((m) => (
            <span key={m.id} style={swatchStyle(m)} />
          ))}
        </div>
        <svg className="laser__frame laser__frame--solid" viewBox="0 0 100 100" preserveAspectRatio="none">
          <rect x="0" y="0" width="100" height="100" pathLength="1" />
        </svg>
        <div className="laser__window">
          <span className="laser__tag" />
        </div>
        {TICKS.map(([text, left, top, liveKey]) => (
          <span key={text} className="laser__tick" data-live={liveKey} style={{ left: `${left / 16}rem`, top: `${top / 16}rem` }}>
            {text}
          </span>
        ))}
        <div className="laser__readout">
          <span>{incoming ? 'Receiving material' : 'Sending material'}</span>
          <strong className="laser__percent">0%</strong>
          <span className="laser__loaded">{incoming ? 'Arrived' : 'Delivered'}</span>
        </div>
      </div>
    </div>
  )
}

// The radar in the bottom-right corner (Figma 813:158): rings around a glowing
// core, a crosshair, a dotted ring that turns and a ping that keeps going out.
function Radar() {
  return (
    <svg className="laser__radar" viewBox="0 0 300 300" aria-hidden="true">
      <defs>
        <radialGradient id="laser-radar-glow">
          <stop offset="0" stopColor="#0072b6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#0072b6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="150" cy="150" r="150" fill="url(#laser-radar-glow)" />
      <circle className="laser__radar-line" cx="150" cy="150" r="110.5" />
      <circle className="laser__radar-line" cx="150" cy="150" r="90.6" />
      <circle className="laser__radar-line laser__radar-line--dots" cx="150" cy="150" r="76" />
      <circle className="laser__radar-line laser__radar-line--strong" cx="150" cy="150" r="64.1" />
      <circle className="laser__radar-line" cx="150" cy="150" r="39.8" />
      <circle className="laser__radar-line laser__radar-line--strong" cx="150" cy="150" r="24.3" />
      <circle className="laser__radar-ping" cx="150" cy="150" r="24.3" />
      <path className="laser__radar-line" d="M150 39.5V95.2M150 204.8V260.5M39.5 150H95.2M204.8 150H260.5" />
      <circle cx="150" cy="150" r="9.9" fill="#0072b6" fillOpacity="0.5" />
      <circle cx="150" cy="150" r="3.8" fill="#ffffff" />
    </svg>
  )
}

const pad = (n) => String(n).padStart(2, '0')
const fmt = (n) => (Math.round((n ?? 0) * 100) / 100).toString()
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// The same number (0…1) for the same inputs, every frame.
const chance = (a, b, salt) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453
  return n - Math.floor(n)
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
// from the top-right corner to the bottom-left one, with a ragged edge.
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
        lands: landsAt(col / (CELLS - 1), row / (CELLS - 1)) * 0.95 + chance(col, row, 1) * 0.05,
        loose: chance(col, row, 2), // which pixels the ghost and the cloud keep
      })
    }
  }
  return cells
}

const rgb = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

// The pixels for `state`, with the dashed window at `shift` (of the frame's
// size, from the frame). The particles' language (particles/render/canvas.js):
// not landed yet but close, the particles breaking up, white and light blue;
// landed outside the window, still a faint blue particle; landed inside it,
// the material itself (white for a moment, as it lands). While it loads, the
// particles' recognition boxes look at it (particles/render/tracker.js).
function drawPixels(canvas, cells, { at, pixels }, shift, t, scanning) {
  const w = Math.round(canvas.clientWidth * PIXEL_RATIO)
  const h = Math.round(canvas.clientHeight * PIXEL_RATIO)
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!pixels || !w) return
  ctx.globalAlpha = pixels
  const cell = w / CELLS
  // the window, in cells
  const left = shift.x * CELLS
  const top = shift.y * CELLS
  const inside = (col, row) => col >= left - 0.5 && col < left + CELLS - 0.5 && row >= top - 0.5 && row < top + CELLS - 0.5
  const loaded = (c) => c.lands <= at && inside(c.col, c.row)

  for (const { col, row, rgb: colour, lands, loose } of cells) {
    const ahead = lands - at // > 0: not landed yet
    let fill
    let size = 1
    if (ahead <= 0) {
      if (inside(col, row)) {
        const fresh = -ahead < FRESH ? 1 + ahead / FRESH : 0
        fill = rgb(mix(colour, PARTICLE.white, fresh * 0.7))
      } else {
        if (loose < 0.55) continue
        fill = rgb(PARTICLE.blue, 0.3)
        size = PARTICLE.size
      }
    } else {
      // as the particles break up ahead of their laser: fewer and smaller, the last ones blue
      const far = ahead / CLOUD
      if (far > 1 || loose < far) continue
      fill = loose > 0.7 ? rgb(PARTICLE.blue, 0.85 * (1 - far)) : rgb(PARTICLE.white, 0.9 * (1 - far))
      size = PARTICLE.size * (1 - far * 0.5)
    }
    const s = cell * size
    ctx.fillStyle = fill
    ctx.fillRect(Math.floor(col * cell + (cell - s) / 2), Math.floor(row * cell + (cell - s) / 2), Math.ceil(s), Math.ceil(s))
  }

  if (scanning) drawBoxes(ctx, cells, loaded, cell, w / 375.2, t)
  ctx.globalAlpha = 1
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
