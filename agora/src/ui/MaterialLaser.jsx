// A material comes in or goes out (Figma, BAP - Design, "Process new design",
// the three "Material received" frames 731:14970, 733:18122 and 738:18393 as one
// animation), over the whole screen but under the camera tiles:
//
//   in   the dotted line runs from the other hall's camera to the middle, a
//        laser builds the material out of pixels, left to right
//   out  the same backwards: the laser takes it apart, right to left, and the
//        line carries it to the other hall's camera
//
// Animated with GSAP. One `state` is tweened; the pixels are drawn from it on a
// canvas every tick, and the glitches over it (glitch.js). It follows the real
// time since `startedAt` (performance.now()), not GSAP's own, which falls behind
// when the screen is busy: the particles screen sweeps along (config/laser.js).
// Sizes as in the design (1080p), in rem (see index.css).

import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { LASER, LEAD, SWEEP, sweepEase } from '../config/laser'
import { MATERIALS_BY_ID } from '../config/materials'
import { getPatternCanvas } from '../textures/patterns'
import { drawGlitch, glitchPower, glitchShift } from './glitch'
import { swatchStyle } from './swatch'

const CELLS = 20 // pixels along one side of the material
const CLOUD = 10 // how many pixels deep the loose ones are, past the laser
const SPARE = 10 // pixels of room on the right, for the ones flying off
const BLUE = '#9ec5ff'
const OUTLINE = '7.69,0 100,0 100,92.31 92.31,100 0,100 0,7.69' // two cut corners, in %
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']

// mode: 'in' | 'out'
export function MaterialLaser({ materialIds, mode, startedAt }) {
  const root = useRef(null)

  useLayoutEffect(() => {
    const incoming = mode === 'in'
    const { sweep, total: end } = LASER[mode]
    const bursts = [
      [0, 0.3],
      [sweep + SWEEP - 0.1, 0.3], // the laser is done
    ]
    // at: where the laser is (0 left … 1 right); built to its left, loose pixels to its right
    const state = { at: incoming ? 0 : 1, pixels: 0, beam: 0 }
    const swatches = [...root.current.querySelectorAll('.laser__swatch')].map((el, i) => ({
      solid: el.querySelector('.laser__solid'),
      beam: el.querySelector('.laser__beam'),
      canvas: el.querySelector('canvas'),
      colors: pixelColors(MATERIALS_BY_ID[materialIds[i]]),
    }))
    const glitch = root.current.querySelector('.laser__glitch')
    const frame = root.current.querySelector('.laser__frame')
    const title = root.current.querySelector('.laser__title')
    let tl
    const draw = () => {
      const t = (performance.now() - startedAt) / 1000
      tl.time(Math.min(t, tl.duration()))
      swatches.forEach((s) => drawSwatch(s, state, incoming))
      const power = glitchPower(bursts, t)
      drawGlitch(glitch, t, power)
      const { shadow, transform } = glitchShift(t, power)
      title.style.textShadow = shadow
      title.style.transform = frame.style.transform = transform
    }

    const ctx = gsap.context((self) => {
      const q = self.selector
      tl = gsap.timeline({ paused: true })
      const routed = route(root.current, incoming)
      const line = incoming ? 0.3 : 1.2

      tl.from(root.current, { opacity: 0, duration: 0.25, ease: 'power1.out' }, 0)
      tl.from(q('.laser__band'), { scaleX: 0, duration: 0.5, ease: 'expo.out', stagger: 0.07 }, 0)
      // the bands of light drift up and down, each its own way, from their place in the design
      const roll = (band, stops, duration) =>
        gsap.to(q(band), { keyframes: { y: [0, ...stops, 0].map((part) => part * root.current.clientHeight), easeEach: 'sine.inOut', ease: 'none' }, ease: 'none', duration, repeat: -1 })
      roll('.laser__band--line', [-0.4, 0.32], 5)
      roll('.laser__band--wide', [0.45, -0.2], 7)
      tl.from(q('.laser__corner'), { opacity: 0, x: (i) => (i % 2 ? 40 : -40), y: (i) => (i < 2 ? -40 : 40), duration: 0.5, ease: 'expo.out' }, incoming ? 0.9 : 0.1)

      if (routed) {
        tl.fromTo(q('.laser__reveal'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, line)
        // the dots keep running, the way the material goes
        gsap.to(q('.laser__dots'), { strokeDashoffset: -13.6 * 40, duration: 12, ease: 'none', repeat: -1 })
        if (!incoming) tl.to(q('.laser__reveal'), { strokeDashoffset: -1, duration: 0.8, ease: 'power2.in' }, 2.5)
      }

      tl.to(state, { pixels: 1, beam: 1, duration: LEAD, ease: 'power2.out' }, sweep - LEAD)
      tl.to(state, { at: incoming ? 1 : 0, duration: SWEEP, ease: sweepEase }, sweep)
      tl.to(state, { beam: 0, pixels: 0, duration: 0.3, ease: 'power2.in' }, sweep + SWEEP)
      tl.fromTo(q('.laser__title'), { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.9, ease: 'power2.inOut' }, sweep + 0.2)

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

  const one = materialIds.length === 1
  return (
    <div className={`laser laser--${mode}`} role="status" ref={root}>
      <span className="laser__band laser__band--wide" />
      <span className="laser__band laser__band--line" />
      <canvas className="laser__glitch" aria-hidden="true" />
      <svg className="laser__route" aria-hidden="true">
        <mask id="laser-route" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <path className="laser__reveal" pathLength="1" />
        </mask>
        <g mask="url(#laser-route)">
          <path className="laser__dots" />
        </g>
      </svg>
      <div className="laser__body">
        <div className="laser__frame">
          {materialIds.map((id) => (
            <div key={id} className="laser__swatch" title={MATERIALS_BY_ID[id].label}>
              <div className="laser__solid">
                <span style={swatchStyle(MATERIALS_BY_ID[id])} />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <polygon points={OUTLINE} />
                </svg>
              </div>
              <canvas aria-hidden="true" />
              <span className="laser__beam" />
            </div>
          ))}
          {CORNERS.map((corner) => (
            <span key={corner} className={`laser__corner laser__corner--${corner}`} />
          ))}
        </div>
        <strong className="laser__title">
          {one ? 'Material' : 'Materials'} {mode === 'in' ? 'received' : 'sent'}
        </strong>
      </div>
    </div>
  )
}

// The dotted line: from under the other hall's camera, half way down, across,
// and down to the top of the material. False when there's no camera to start at.
function route(root, incoming) {
  const camera = document.querySelector('.tile__cam--remote')?.getBoundingClientRect()
  if (!camera?.width) return false
  const box = root.getBoundingClientRect()
  const frame = root.querySelector('.laser__frame').getBoundingClientRect()
  const x1 = camera.left + camera.width / 2 - box.left
  const x2 = frame.left + frame.width / 2 - box.left
  const y1 = camera.bottom - box.top + 4
  const y2 = frame.top - box.top
  if (y2 <= y1) return false // a small window: the camera is over the material
  const mid = (y1 + y2) / 2
  const points = [[x1, y1], [x1, mid], [x2, mid], [x2, y2]]
  if (!incoming) points.reverse()
  for (const path of root.querySelectorAll('.laser__route path')) path.setAttribute('d', `M${points.join('L')}`)
  return true
}

// The material's colours as CELLS × CELLS pixels: its texture, very small.
function pixelColors(material) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = CELLS
  const ctx = canvas.getContext('2d')
  if (material.pattern) ctx.drawImage(getPatternCanvas(material), 0, 0, CELLS, CELLS)
  else {
    ctx.fillStyle = material.row.color
    ctx.fillRect(0, 0, CELLS, CELLS)
  }
  const { data } = ctx.getImageData(0, 0, CELLS, CELLS)
  return (col, row) => {
    const i = (row * CELLS + Math.min(col, CELLS - 1)) * 4
    return `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`
  }
}

// The same number (0…1) for the same pixel, every frame.
const chance = (col, row, salt) => {
  const n = Math.sin(col * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453
  return n - Math.floor(n)
}

function drawSwatch({ solid, beam, canvas, colors }, { at, pixels, beam: glow }, incoming) {
  solid.style.clipPath = `inset(0 ${(1 - at) * 100}% 0 0)`
  beam.style.left = `${at * 100}%`
  beam.style.opacity = glow
  beam.style.transform = `translateX(-50%) scaleY(${glow})`

  const w = Math.round(canvas.clientWidth * devicePixelRatio)
  const h = Math.round(canvas.clientHeight * devicePixelRatio)
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!pixels) return
  ctx.globalAlpha = pixels
  const cell = h / CELLS
  // coming in, they stay inside the frame; going out, they fly off to the right
  const last = incoming ? CELLS : CELLS + SPARE
  for (let col = Math.ceil(at * CELLS); col < last; col++) {
    const far = (col - at * CELLS) / CLOUD
    if (far > 1) break
    const size = cell * 0.84 * (1 - far * 0.55)
    for (let row = 0; row < CELLS; row++) {
      if (chance(col, row, 1) < far) continue
      ctx.fillStyle = chance(col, row, 2) < 0.1 ? BLUE : colors(col, row)
      ctx.fillRect(col * cell + (cell - size) / 2, row * cell + (cell - size) / 2, size, size)
    }
  }
  ctx.globalAlpha = 1
}
