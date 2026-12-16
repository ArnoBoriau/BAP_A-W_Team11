// The giver's screen: full screen, no room. The game deals you OFFER (4)
// materials, each from a different category (see dealOffer in state/game.js);
// you choose PICKS of them FOR the other hall, and they put it anywhere in
// the house. You never see the house while
// you choose; after they've placed it, you see what they did (ui/Interlude.jsx).
//
//   material phase → the picker (Figma, BAP - Design, 813:1262): the four
//                    materials as a list on the left, the one you picked big
//                    in the middle, what it is on the right, Send below
//   place phase    → the laser takes it away (MaterialLaser.jsx), then
//                    "Your material is on its way", while they place it
//                    (Sent, below, in the picker's look)
//
// The picker is the design's 1920 × 1080 frame, drawn in rem (1rem = 16px at
// 1080p, 32px on a 4K TV: see index.css), so it matches the design on both.
// Kept calm: the design's rules, bars and number columns are there as quiet
// decoration (ui/hudNumbers.js); its small HUD labels are left out. The frames
// are the design's own pictures (assets/hud/picker); what shows a material
// (its swatch, the big shape in the middle) is drawn here, in the material's
// own texture. The camera tiles top right are PresenceTile.jsx.
//
// The middle and the right answer the choice. They're never empty: a turn
// starts with the first of the four already picked (the design shows one
// picked), and the choice moves as you click another.

import { useEffect, useId, useRef, useState } from 'react'
import gsap from 'gsap'
import { MATERIALS_BY_ID } from '../config/materials'
import { CATEGORIES_BY_ID } from '../config/categories'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../state/store'
import { dealOffer, materialsWord, picksFor } from '../state/game'
import { LASER, laserStart } from '../config/laser'
import { swatchStyle } from './swatch'
import { SLAB, SLAB_H, SLAB_W } from './slab'
import fxLines from '../assets/hud/picker/fx-lines.svg'
import fxDots from '../assets/hud/picker/fx-dots.svg'
import glow from '../assets/hud/picker/glow.svg'
import previewFrame from '../assets/hud/picker/preview-frame.svg'
import connector from '../assets/hud/picker/connector.svg'
import detailBg from '../assets/hud/picker/detail-bg.svg'
import detailAccent from '../assets/hud/picker/detail-accent.svg'
import usageBg from '../assets/hud/picker/usage-bg.svg'
import cardBg from '../assets/hud/picker/card-bg.svg'
import cardBgChosen from '../assets/hud/picker/card-bg-chosen.svg'
import cardBrackets from '../assets/hud/picker/card-brackets.svg'
import sendArrow from '../assets/hud/picker/send-arrow.svg'
import iconGloss from '../assets/hud/picker/icon-gloss.svg'
import iconRelief from '../assets/hud/picker/icon-relief.svg'
import { Logo } from './Logo'
import { DriftBackdrop } from './DriftBackdrop'
import { BARS, NUMBERS_LEFT, NUMBERS_RIGHT, RULES } from './hudNumbers'

// A place on the design's 1920 × 1080 frame, in px, as rem.
const rem = (px) => `${px / 16}rem`
const at = (x, y, w, h) => ({ left: rem(x), top: rem(y), ...(w != null && { width: rem(w) }), ...(h != null && { height: rem(h) }) })
const span = (x, y, w, h) => (x <= 0 && w >= 1900 ? { left: 0, top: rem(y), width: '100%', ...(h != null && { height: rem(h) }) } : at(x, y, w, h))

// Sent, the picker doesn't cut away: it stays, as it was, for HOLD seconds
// while it lets go (its parts fade out, its material becomes the scanner's
// frame: MaterialLaser.jsx draws that part, over it).
const HOLD = 1.1

export function GiveScreen({ sent = false }) {
  const game = useGame((s) => s.game)
  // sent: it was placed already, but "on its way" stays a moment (App.jsx)
  const picking = game.phase === 'material' && !sent
  // the game as it was when you sent: the picker lets go from it, not from the new turn
  const [held, setHeld] = useState(game)
  const [was, setWas] = useState(picking)
  const [leaving, setLeaving] = useState(false)
  if (picking && held !== game) setHeld(game)
  if (was !== picking) {
    setWas(picking)
    setLeaving(!picking)
  }
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(false), HOLD * 1000)
    return () => clearTimeout(timer)
  }, [leaving])
  return <div className="give">{picking || leaving ? <Picker game={picking ? game : held} leaving={!picking} /> : <Sent />}</div>
}

function Picker({ game, leaving }) {
  const { sendMaterials, preview } = useGame(useShallow((s) => ({ sendMaterials: s.sendMaterials, preview: s.preview })))
  const root = useRef(null)
  const needed = picksFor(game)
  const single = needed === 1
  // This turn's offer: the same four in both windows, for the whole turn.
  const offer = dealOffer(game)

  // Local until they're sent: the other hall only sees the final choice.
  // Tied to the round. A new turn starts with the first of the four already
  // picked (when it's one to send), so the middle and the right are never empty;
  // click another to change it.
  const first = offer[0].materialId
  const start = { round: game.round, ids: single ? [first] : [], last: single ? first : null }
  const [choice, setChoice] = useState({ round: 0, ids: [], last: null })
  const current = choice.round === game.round ? choice : start
  const chosen = current.ids
  const full = chosen.length >= needed

  // One to send: a click picks it (another click picks another, nothing to
  // undo). Several: a click adds it, or takes it off again.
  const toggle = (id) => {
    if (single) setChoice({ round: game.round, ids: [id], last: id })
    else if (chosen.includes(id)) setChoice({ round: game.round, ids: chosen.filter((x) => x !== id), last: null })
    else if (!full) setChoice({ round: game.round, ids: [...chosen, id], last: id })
  }

  // This hall sees the material clicked last already (their particles screen), before it's sent.
  const shownId = current.last ?? chosen.at(-1) ?? first
  useEffect(() => {
    if (!leaving) preview({ round: game.round, materialId: shownId })
  }, [preview, game.round, shownId, leaving])

  // Sent: everything but the material lets go. The backdrop stays (the
  // scanner's own comes in over it), the material goes on as the scanner's frame.
  useEffect(() => {
    if (!leaving) return
    const ctx = gsap.context((self) => {
      const q = self.selector
      const out = { duration: 0.5, ease: 'sine.inOut' }
      gsap.to(q('.pick__head'), { opacity: 0, y: -16, ...out })
      gsap.to(q('.pick__card'), { opacity: 0, x: -36, stagger: 0.05, ...out })
      gsap.to(q('.pick__detail'), { opacity: 0, x: 28, ...out })
      gsap.to(q('.pick__send'), { opacity: 0, y: 14, ...out, duration: 0.4 })
      gsap.to(q('.pick__preview .pick__fx'), { opacity: 0, ...out })
      gsap.to(q('.pick__slab'), { opacity: 0, duration: 0.3, delay: 0.1, ease: 'sine.inOut' })
    }, root)
    return () => ctx.revert()
  }, [leaving])

  const shown = shownId ? MATERIALS_BY_ID[shownId] : null
  const count = `${needed} material${needed === 1 ? '' : 's'}`

  return (
    <div className="pick" ref={root} style={leaving ? { pointerEvents: 'none' } : undefined}>
      <Backdrop />

      <Logo />
      <header className="pick__head" style={at(54, 123.4, 1172)}>
        <h2 className="pick__title">It’s your turn to choose {single ? 'a material' : 'materials'}</h2>
        <p className="pick__lead">
          The other hall is designing the house. Pick <strong>{count}</strong> for them.
        </p>
      </header>

      <div className="pick__stage">

      <Preview material={shown} />
      <Detail material={shown} />

      <div
        className="pick__list"
        style={at(223.8, 318.01)}
        role={single ? 'radiogroup' : 'group'}
        aria-label={`Materials, choose ${materialsWord(needed)}`}
      >
        {offer.map(({ materialId }) => {
          const material = MATERIALS_BY_ID[materialId]
          const order = chosen.indexOf(material.id) + 1
          return (
            <button
              key={material.id}
              type="button"
              className="pick__card"
              role={single ? 'radio' : undefined}
              aria-checked={single ? order > 0 : undefined}
              aria-pressed={single ? undefined : order > 0}
              data-chosen={order > 0}
              data-full={!single && full && !order}
              onClick={() => toggle(material.id)}
            >
              <img className="pick__card-bg" src={cardBg} alt="" />
              <img className="pick__card-bg pick__card-bg--chosen" src={cardBgChosen} alt="" />
              <i className="pick__card-top" />
              <i className="pick__card-side" />
              <span className="pick__swatch" style={cutSwatch(material)}>
                {!single && order > 0 && <span className="pick__order">{order}</span>}
              </span>
              <span className="pick__name" style={nameSize(shortName(material))}>
                {shortName(material)}
              </span>
              <img className="pick__brackets" src={cardBrackets} alt="" />
            </button>
          )
        })}
      </div>

      <button type="button" className="hud-button pick__send" disabled={!full || leaving} onClick={() => sendMaterials(chosen)}>
        <span className="hud-button__text">Send</span>
        <img className="hud-button__icon" src={sendArrow} alt="" />
      </button>
      </div>
    </div>
  )
}

// A material's swatch in the list: its texture, cut at two corners, with the
// design's light-to-dark sheen over it.
function cutSwatch(material) {
  const { background } = swatchStyle(material)
  return { background: `linear-gradient(135deg, rgba(255,255,255,0.16), rgba(0,0,0,0.14)), ${background}` }
}

// On the card, the name without the explanation in brackets: "PHA", not
// "PHA (polyhydroxyalkanoates)". The detail panel has the whole name.
const shortName = (material) => material.label.replace(/\s*\(.*\)\s*$/, '') || material.label

// The name as big as the design's (28.6 px) while its longest word fits the
// card in one line; longer names wrap between words. JetBrains Mono's letters
// are all 0.6 em wide, so the size follows from the letter count.
const NAME_WIDTH = 150 // px: from the swatch to the card's right edge
function nameSize(label) {
  const longest = Math.max(...label.split(/[\s-]+/).map((w) => w.length + 1)) - 1 // a hyphen stays on its line
  const px = Math.max(13, Math.min(28.6, NAME_WIDTH / (0.6 * longest)))
  return { fontSize: rem(px) }
}

// The name in the info panel stays on one line, in the panel: as big as the
// design's (25 px) while it fits the 443 px, smaller for the longest names.
// What was in brackets ("PET") moves to the line under it.
const ABOUT_WIDTH = 443.4 // px
const abbreviation = (material) => material.label.match(/\(([^)]*)\)\s*$/)?.[1] ?? null
function aboutNameSize(label) {
  const px = Math.max(14, Math.min(25, ABOUT_WIDTH / (0.6 * label.length)))
  return { fontSize: rem(px) }
}

// "Matte, with a deep relief": what the material's settings say about it, for the
// detail panel (the catalogue has no maker or description: data/README.md).
function describe(material) {
  const { roughness = 0.6, metalness = 0 } = material.row
  const finish = material.row.params?.mirror ? 'a mirror' : roughness < 0.2 ? 'glossy' : roughness < 0.45 ? 'satin' : 'matte'
  const bump = material.bump
  const relief = bump <= 0.05 ? 'smooth' : bump < 0.8 ? 'with a light relief' : bump < 1.6 ? 'with a relief' : 'with a deep relief'
  const kind = material.through ? 'See-through glass' : metalness >= 0.5 ? 'Metal' : CATEGORIES_BY_ID[material.category].label
  return `${kind}: ${finish}, ${relief}. The pattern repeats every ${material.tileSize} m.`
}

// The two meters (Figma 1003:66233), both straight from the material's
// settings in the catalogue, 0…10 lit bars:
//   Gloss   how shiny it is: 1 − roughness (a mirror is full), a coat adds a little
//   Relief  how deep its surface is: bump, 0 flat … 2 deep
const bars = (value) => Math.round(Math.min(1, Math.max(0, value)) * 10)
function gloss(material) {
  const { roughness = 0.6, clearcoat = 0, params = {} } = material.row
  return params.mirror ? 1 : 1 - roughness + clearcoat * 0.25
}

// Behind everything, kept quiet: the vignette, a soft band of light, fine
// scanlines and dots, and the blue glow in the middle.
function Backdrop() {
  return (
    <div className="pick__backdrop" aria-hidden="true">
      <i className="pick__fx pick__vignette" />
      <i className="pick__fx" style={{ ...span(0, 300, 1920, 170), background: 'linear-gradient(rgba(158,197,255,0), rgba(158,197,255,0.1), rgba(158,197,255,0))' }} />
      <img className="pick__fx" src={fxLines} alt="" style={{ ...span(0, 0, 1920, 1081), height: '100%' }} />
      <img className="pick__fx" src={fxDots} alt="" style={{ ...span(0, 0, 1918, 1076), height: '100%' }} />
      <img className="pick__fx" src={glow} alt="" style={{ left: '-6%', top: '-7%', width: '112%', height: '114%' }} />
      {/* the design's rules, bars and number columns (Figma 1003:66233) */}
      {RULES.map(([x, y, w, a]) => (
        <i key={`${x}-${y}`} className="pick__fx pick__rule" style={{ ...span(x, y, w, 1), opacity: a }} />
      ))}
      {BARS.map(([x, y, w, h, color]) => (
        <i key={`${x}-${y}`} className="pick__fx" style={{ ...span(x, y, w, h), background: color }} />
      ))}
      <p className="pick__fx pick__numbers" style={at(47.17, 283.04)}>
        {NUMBERS_LEFT.join('\n')}
      </p>
      <p className="pick__fx pick__numbers" style={{ top: rem(283.04), right: rem(66.8) }}>
        {NUMBERS_RIGHT.join('\n')}
      </p>
    </div>
  )
}

// Middle: the material you picked, big, as the design's seven-sided slab
// (Figma 813:1333): a blue and a white edge behind it, its texture with a
// sheen, fine horizontal lines and a few white diagonals over it.
//
// It breathes: each corner drifts slowly to a new spot close by (GSAP, at
// most WOBBLE px), and every layer is redrawn from those corners on GSAP's
// ticker, so the edges, the texture and the lines move together like joints.
// Not with reduced motion.
const BLUE_EDGE = [-10.8032, 0] // the design's offsets of the two edges behind
const WHITE_EDGE = [10.8033, 4.3219]
const WOBBLE = 7 // px on the design's frame, each way
const toPoints = (pts, [dx, dy] = [0, 0]) => pts.map(([x, y]) => `${x + dx},${y + dy}`).join(' ')
const toClip = (pts) => `polygon(${pts.map(([x, y]) => `${(x / SLAB_W) * 100}% ${(y / SLAB_H) * 100}%`).join(', ')})`
// The white diagonals, corner to corner: 3 → 0 → 4 → 1 → 5, and 2 → 6.
const toDiagonals = (p) => `M${p[3]}L${p[0]}L${p[4]}L${p[1]}L${p[5]}M${p[2]}L${p[6]}`

function Preview({ material }) {
  const id = useId().replace(/:/g, '')
  const slab = useRef(null)

  useEffect(() => {
    const el = slab.current
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const corners = SLAB.map(() => ({ x: 0, y: 0 }))
    const ctx = gsap.context(() => {
      for (const corner of corners) {
        gsap.to(corner, {
          x: () => gsap.utils.random(-WOBBLE, WOBBLE),
          y: () => gsap.utils.random(-WOBBLE, WOBBLE),
          duration: () => gsap.utils.random(2.4, 4.2),
          delay: gsap.utils.random(0, 1.5),
          ease: 'sine.inOut',
          repeat: -1,
          repeatRefresh: true, // a new spot every time
        })
      }
    })
    const draw = () => {
      const pts = SLAB.map(([x, y], i) => [x + corners[i].x, y + corners[i].y])
      const own = toPoints(pts)
      for (const polygon of el.querySelectorAll('polygon[data-edge]')) {
        const edge = polygon.dataset.edge
        polygon.setAttribute('points', edge === 'blue' ? toPoints(pts, BLUE_EDGE) : edge === 'white' ? toPoints(pts, WHITE_EDGE) : own)
      }
      el.querySelector('path[data-diagonals]')?.setAttribute('d', toDiagonals(pts))
      el.style.setProperty('--slab-clip', toClip(pts))
    }
    gsap.ticker.add(draw)
    return () => {
      gsap.ticker.remove(draw)
      ctx.revert()
    }
  }, [])

  return (
    <div className="pick__preview" aria-hidden="true">
      <div ref={slab} className="pick__slab" style={{ ...at(960 - SLAB_W / 2, 379.51, SLAB_W, SLAB_H), '--slab-clip': toClip(SLAB) }}>
        <svg viewBox={`0 0 ${SLAB_W} ${SLAB_H}`} fill="none">
          <polygon data-edge="blue" points={toPoints(SLAB, BLUE_EDGE)} opacity="0.9" fill="#1A8CFF" fillOpacity="0.5" stroke="#1A8CFF" strokeWidth="1.4" />
          <polygon data-edge="white" points={toPoints(SLAB, WHITE_EDGE)} opacity="0.7" fill="white" fillOpacity="0.25" stroke="white" strokeWidth="1.4" />
          <polygon data-edge="own" points={toPoints(SLAB)} fill="#02070D" fillOpacity="0.85" />
        </svg>
        {material && <span key={material.id} className="pick__slab-fill" style={swatchStyle(material)} />}
        <svg viewBox={`0 0 ${SLAB_W} ${SLAB_H}`} fill="none">
          <defs>
            <linearGradient id={`${id}sheen`} x1="11.5627" y1="0.723067" x2="317.065" y2="300.115" gradientUnits="userSpaceOnUse">
              <stop stopColor="white" stopOpacity="0.32" />
              <stop offset="1" stopOpacity="0.25" />
            </linearGradient>
            <pattern id={`${id}lines`} width={SLAB_W} height="5.61767" patternUnits="userSpaceOnUse" y="0.723067">
              <path d={`M0 0H${SLAB_W}`} stroke="black" strokeOpacity="0.2" strokeWidth="1.4" />
            </pattern>
          </defs>
          {material && <polygon data-edge="own" points={toPoints(SLAB)} fill={`url(#${id}sheen)`} />}
          <polygon data-edge="own" points={toPoints(SLAB)} fill={`url(#${id}lines)`} />
          <polygon data-edge="own" points={toPoints(SLAB)} stroke="black" />
          {material && <path data-diagonals="" d={toDiagonals(SLAB)} stroke="white" strokeOpacity="0.45" />}
        </svg>
      </div>
      <img className="pick__fx" src={previewFrame} alt="" style={at(960 - 587.358 / 2, 304.77, 587.358, 587.358)} />
    </div>
  )
}

// Right: what the material is (Figma 813:1344…1378). The catalogue has a
// name, categories and the settings it's drawn with; the bars show how
// matte it is and how deep its relief.
function Detail({ material }) {
  const categories = material?.categories.map((c) => CATEGORIES_BY_ID[c].label).join(' • ')
  const shine = material ? bars(gloss(material)) : 0
  const relief = material ? bars(material.bump / 2) : 0
  return (
    <section className="pick__detail" aria-live="polite" aria-label="The material you picked">
      <img className="pick__fx" src={connector} alt="" style={at(1157.74, 533.28, 153.399, 44.1128)} />
      <img className="pick__fx" src={detailBg} alt="" style={at(1309.09, 438.07, 492.01, 166.509)} />
      <img className="pick__fx" src={detailAccent} alt="" style={at(1310.46, 446.07, 7.02973, 157.243)} />
      {material && (
        <div key={material.id} className="pick__about" style={at(1339.8, 456.27, 443.436)}>
          <h3 className="pick__about-name" style={aboutNameSize(shortName(material))}>
            {shortName(material)}
          </h3>
          <p className="pick__about-meta">{[abbreviation(material), categories].filter(Boolean).join(' • ')}</p>
          <p className="pick__about-text">{describe(material)}</p>
        </div>
      )}
      <img className="pick__fx" src={usageBg} alt="" style={at(1309.09, 626.76, 492.01, 119.335)} />
      <Meter label="Gloss" icon={iconGloss} lit={shine} style={at(1339.8, 654.78, 388, 28)} />
      <Meter label="Relief" icon={iconRelief} lit={relief} style={at(1339.8, 692.78, 388, 32)} />
    </section>
  )
}

function Meter({ label, icon, lit, style }) {
  return (
    <div className="pick__meter" style={style}>
      <img className="pick__meter-icon" src={icon} alt="" />
      <span className="pick__meter-label">{label}</span>
      <span className="pick__meter-bars" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={10} aria-valuenow={lit}>
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} data-lit={i < lit} />
        ))}
      </span>
    </div>
  )
}

// Sent: while the other hall places it (Figma 1003:66736): the title, and
// under it a bar with "Sending to other hall". Nothing shows until "Material
// sent" (MaterialLaser.jsx, over the whole screen) has played, so its text
// doesn't show through; then the title fades in, and the drifting pixels carry
// on from where the scanner's were (the same ones, MaterialLaser.jsx's Drift).
// Opened later (a reload): straight away.
//
// The bar only shows that it's on its way: it fills to about a third and then
// creeps on, slowly, for as long as the other hall takes.
function Sent() {
  const game = useGame((s) => s.game)
  const one = (game.lastMove?.materialIds ?? game.materialIds).length === 1
  const [startedAt] = useState(() => laserStart(game.sentAt))
  const [wait] = useState(() => Math.max(0, startedAt + LASER.out.total * 1000 - performance.now()))
  const [over, setOver] = useState(wait === 0)
  useEffect(() => {
    if (over) return
    const timer = setTimeout(() => setOver(true), wait)
    return () => clearTimeout(timer)
  }, [over, wait])
  return (
    <div className="pick">
      <DriftBackdrop startedAt={startedAt} drift={over} />
      <div className="pick__sent" role="status" style={{ animationDelay: `${wait}ms`, '--wait': `${wait}ms` }}>
        <Logo />
        <div className="pick__stage">
        <h2 className="pick__title pick__sent-title" style={at(0, 494.5, 1920)}>
          {one ? 'Your material is on the way' : 'Your materials are on their way'}
        </h2>
        <div className="pick__sending" style={at(621.26, 967.74, 676.55)}>
          <span className="pick__sending-bar">
            <i />
          </span>
          <p>Sending to the other hall</p>
        </div>
        </div>
      </div>
    </div>
  )
}
