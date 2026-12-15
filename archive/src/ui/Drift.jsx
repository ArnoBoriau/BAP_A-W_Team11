import { useEffect, useRef } from 'react'

const PARTICLE = { white: [255, 255, 255], blue: [158, 197, 255] }
const PIXEL_RATIO = 1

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

const rgb = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`

let specks = null
const field = { cols: 0, white: null, blue: null, t: 0 }
const driftPaths = { white: [], blue: [] }

function drawDrift(canvas, t) {
  const w = Math.round(canvas.clientWidth * PIXEL_RATIO)
  const h = Math.round(canvas.clientHeight * PIXEL_RATIO)
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!w) return
  specks ??= makeDrift()
  const cell = h / ROWS
  const cols = Math.ceil(w / cell) + 1
  if (field.cols !== cols) Object.assign(field, { cols, white: new Float32Array(cols * ROWS), blue: new Float32Array(cols * ROWS) })
  const dt = Math.min(0.1, Math.max(0, t - field.t))
  field.t = t
  for (let i = 0; i < field.white.length; i++) {
    field.white[i] = Math.max(0, field.white[i] - dt / TRAIL[0])
    field.blue[i] = Math.max(0, field.blue[i] - dt / TRAIL[1])
  }

  const unit = w / 1920
  for (const p of specks) {
    const span = p.to - p.from
    const along = (((p.start + p.speed * 0.7 * t) % span) + span) % span
    const x = p.from + along
    const edge = Math.min(1, along / 160, (span - along) / 160)
    const y = bandY(p.line, x) + p.off + Math.sin(t / p.period + p.phase) * p.sway
    const col = Math.floor((x * unit) / cell)
    const row = Math.floor((y * unit) / cell)
    if (row < 0 || row >= ROWS || col < 0 || col >= cols) continue
    const i = row * cols + col
    if (p.lit > 0.8) field.white[i] = Math.max(field.white[i], p.lit * edge)
    field.blue[i] = Math.max(field.blue[i], p.lit * edge * 0.9)
  }

  for (let l = 0; l <= LEVELS; l++) {
    driftPaths.white[l] = new Path2D()
    driftPaths.blue[l] = new Path2D()
  }
  for (let row = 0; row < ROWS; row++) {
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


export function Drift() {
  const canvas = useRef(null)
  useEffect(() => {
    const start = performance.now()
    let frame
    const draw = () => {
      drawDrift(canvas.current, (performance.now() - start) / 1000)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas className="hallway__drift" ref={canvas} aria-hidden="true" />
}
