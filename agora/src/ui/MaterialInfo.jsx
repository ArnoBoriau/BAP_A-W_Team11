import { useEffect, useState } from 'react'
import { CATEGORIES_BY_ID } from '../config/categories'
import { swatchStyle } from './swatch'

const ZONES = {
  short: { x: 690, width: 240, top: 49, height: 60, max: 42, min: 34 },
  long: { x: 500, width: 440, top: 34, height: 88, max: 34, min: 22 },
}

const CATEGORY_NOTES = {
  wood: 'Warm and natural, easy to work with.',
  stone: 'Solid and durable, cut from the earth.',
  concrete: 'Heavy and strong, cast to any shape.',
  ceramics: 'Fired clay: hard, durable and easy to clean.',
  glass: 'Brings daylight inside.',
  metals: 'Strong and long-lasting, cool to the touch.',
  plastics: 'Light, versatile and easy to shape.',
  bioplastics: 'Made from renewable, plant-based sources.',
  natural: 'Grown or harvested, with little processing.',
}

function widthPerPixel(label) {
  const context = document.createElement('canvas').getContext('2d')
  context.font = '100px Michroma'
  return context.measureText(label).width / 100
}

function titleLayout(label) {
  const perPixel = widthPerPixel(label)
  const { short, long } = ZONES
  if (perPixel * short.min <= short.width) return { long: false, zone: short, size: Math.min(short.max, short.width / perPixel) }
  return { long: true, zone: long, size: Math.max(long.min, Math.min(long.max, long.width / perPixel)) }
}

const bars = (count) =>
  Array.from({ length: count }, (_, i) => `M ${16 * i} 24 L ${16 * i + 4} 24 L ${16 * i + 18} 0 L ${16 * i + 14} 0 Z`).join(' ')

const SHAPES = {
  short: {
    outer:
      'M 354 58 L 330 34 L 162 34 L 138 58 L 74.06 58 L 0 132.06 L 0 541.94 L 74.06 616 L 704 616 L 728 640 L 930 640 L 954 616 L 983.94 616 L 1028 571.94 L 1028 542.06 L 1010 524.06 L 1010 339.94 L 1028 321.94 L 1028 64.06 L 963.94 0 L 592.06 0 L 534.06 58 L 354 58 Z',
    frame:
      'M 60 58 L 520 58 L 578 0 L 930 0 L 980 50 L 980 288 L 962 306 L 962 510 L 980 528 L 980 538 L 950 568 L 60 568 L 0 508 L 0 118 L 60 58 Z',
    inner:
      'M 0 43.98 L 0 422.38 L 51.8 474.18 L 930.2 474.18 L 951.2 453.18 L 934 435.98 L 934 220.38 L 952 202.38 L 952 0 L 903.8 52.18 L 660.2 52.18 L 630.2 22.18 L 21.8 22.18 L 0 43.98 Z',
    innerY: 103.82,
    plate: 'M 30 58 L 490 58 L 548 0 L 900 0 L 948.22 48.45 L 882 118 L 650 118 L 620 88 L 0 88 L 30 58 Z',
    stripes: { x: 157.94, y: 44.61, count: 10 },
  },
  long: {
    outer:
      'M 350 58 L 285 58 L 261 34 L 132 34 L 108 58 L 74.06 58 L 0 132.06 L 0 541.94 L 74.06 616 L 704 616 L 728 640 L 930 640 L 954 616 L 983.94 616 L 1028 571.94 L 1028 542.06 L 1010 524.06 L 1010 339.94 L 1028 321.94 L 1028 64.06 L 963.94 0 L 408 0 L 350 58 Z',
    frame:
      'M 60 58 L 336 58 L 394 0 L 930 0 L 980 50 L 980 288 L 962 306 L 962 510 L 980 528 L 980 538 L 950 568 L 60 568 L 0 508 L 0 118 L 60 58 Z',
    inner:
      'M 0 40 L 0 418.4 L 51.8 470.2 L 930.2 470.2 L 951.2 449.2 L 934 432 L 934 216.4 L 952 198.4 L 952 0 L 903.8 48.2 L 476.2 48.2 L 446.2 18.2 L 21.8 18.2 L 0 40 Z',
    innerY: 107.8,
    plate: 'M 30 58 L 306 58 L 364 0 L 900 0 L 950 50 L 882 118 L 466 118 L 436 88 L 0 88 L 30 58 Z',
    stripes: { x: 146, y: 46, count: 6 },
  },
}

const SLABS = [
  '119.4,193.4 411.9,207.3 418.5,536.7 119.4,520.9',
  '111.9,184.2 404.5,198.1 411.1,527.5 111.9,511.7',
  '104.9,176.2 397.4,190 404,519.5 104.9,503.7',
]

function finishOf(material) {
  const { metalness = 0, roughness = 0.6, clearcoat = 0 } = material.row
  if (metalness >= 0.5) return 'Metallic'
  if (clearcoat > 0 || roughness <= 0.3) return 'Glossy'
  return roughness >= 0.7 ? 'Matte' : 'Satin'
}

function describe(material) {
  const { bump = 0.5, metalness = 0, clearcoat = 0, params = {} } = material.row
  const relief = bump < 0.3 ? 'smooth' : bump < 1 ? 'lightly textured' : 'textured'
  const first = `${finishOf(material)}, ${relief} ${material.family}.`
  const note = CATEGORY_NOTES[material.category]
  let second = null
  if (params.mirror) second = 'Mirror-like: it reflects the house.'
  else if (material.through || params.transmission > 0) second = 'Transparent: it lets the light through.'
  else if (metalness >= 0.5) second = 'A metal that catches the light.'
  else if (clearcoat > 0) second = 'With a glossy layer on top.'
  return [first, note, second].filter(Boolean).join('\n')
}

export function MaterialInfo({ material, onClose }) {
  const [, setFontReady] = useState(false)
  useEffect(() => {
    document.fonts.load('1rem Michroma').then(() => setFontReady(true))
  }, [])
  const title = titleLayout(material.label)
  const long = title.long
  const shape = long ? SHAPES.long : SHAPES.short
  const categories = material.categories.map((id) => CATEGORIES_BY_ID[id]?.label ?? id)
  const family = material.family.charAt(0).toUpperCase() + material.family.slice(1)
  const description = material.row.description ?? describe(material)
  const rows = [
    ['Finish', finishOf(material)],
    ['Pattern', `${material.tileSize} m`],
    ['Section', categories.join(' / ')],
  ]

  return (
    <div className="info" role="dialog" aria-modal="true" aria-label={material.label}>
      <button type="button" className="info__backdrop" aria-label="Close" onClick={onClose} />
      <div className="info__card" data-long={long}>
        <svg className="info__frame" viewBox="0 0 1028 640" aria-hidden="true">
          <path d={shape.outer} fill="none" stroke="#9EC5FF" strokeOpacity="0.5" strokeWidth="1.2" />
          <path d={shape.frame} transform="translate(24 24)" fill="#0E1111" stroke="#D1E3FF" strokeWidth="2" />
          <path d={shape.inner} transform={`translate(38 ${shape.innerY})`} fill="none" stroke="#9EC5FF" strokeOpacity="0.3" />
          <path d={shape.plate} transform="translate(54 24)" fill="#0072B6" stroke="#D1E3FF" strokeWidth="2" />
          <path d={bars(shape.stripes.count)} transform={`translate(${shape.stripes.x} ${shape.stripes.y})`} fill="#9EC5FF" />
          <path d={bars(11)} transform="translate(741.4 606.5)" fill="#9EC5FF" />
          {SLABS.map((points) => (
            <polygon key={points} points={points} fill="#0E1111" stroke="#FFFFFF" strokeWidth="2" />
          ))}
        </svg>
        <h2
          className="info__title"
          style={{
            left: `${title.zone.x / 16}rem`,
            top: `${title.zone.top / 16}rem`,
            width: `${title.zone.width / 16}rem`,
            height: `${title.zone.height / 16}rem`,
            fontSize: `${title.size / 16}rem`,
          }}
        >
          {material.label}
        </h2>
        <span className="info__swatch" style={swatchStyle(material)} />
        <p className="info__line">{`${categories[0]}  •  ${family}`}</p>
        {description && <p className="info__text">{description}</p>}
        <dl className="info__rows">
          {rows.map(([name, value]) => (
            <div key={name} className="info__row">
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <button type="button" className="info__close" onClick={onClose}>
        <svg viewBox="0 0 288 138" aria-hidden="true">
          <path d="M 27.41 0 L 177.41 0 L 150 27.41 L 150 56 L 0 56 L 0 27.41 L 27.41 0 Z" fill="#06090E" fillOpacity="0.85" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="4" />
          <path d="M 177.41 0 L 287.55 0 L 287.55 110.14 L 260.14 137.55 L 150 137.55 L 150 27.41 L 177.41 0 Z" fill="#06090E" fillOpacity="0.85" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="4" />
          <path d="M 247.8 39.8 L 189.8 97.8 M 189.8 39.8 L 247.8 97.8" fill="none" stroke="#FFFFFF" strokeWidth="8" />
        </svg>
        <span className="info__close-text">Close</span>
      </button>
    </div>
  )
}
