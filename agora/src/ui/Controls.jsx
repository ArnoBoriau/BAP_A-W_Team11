// How to move around: a gesture, its icon, then what it does.
//
//   house   the placer's screen, bottom right over the house (Figma, BAP -
//           Design, "Process" 788:1245 and its "Legende extra" 788:1389): a
//           dark panel with cut corners in a double frame, "CONTROLS" and
//           "4 GESTURES" over it, a numbered row per gesture with dashes
//           under it, thin rules between.
//   picker  the giver's picker, in the row under the cards (GiveScreen.jsx):
//           just "Pinch • select", in the earlier rounded style (node 650:510).
//
// The icons are the designers' (src/assets/gestures, src/assets/hud).

import pinch from '../assets/gestures/pinch.svg'
import dragHand from '../assets/gestures/drag-hand.svg'
import dragArrow1 from '../assets/gestures/drag-arrow-1.svg'
import dragArrow2 from '../assets/gestures/drag-arrow-2.svg'
import dragArrow3 from '../assets/gestures/drag-arrow-3.svg'
import dragArrow4 from '../assets/gestures/drag-arrow-4.svg'
import zoom from '../assets/gestures/zoom.svg'
import fist from '../assets/gestures/fist.svg'
import hudPinch from '../assets/hud/gesture-pinch.svg'
import hudCut from '../assets/hud/gesture-cut.svg'
import hudZoom from '../assets/hud/gesture-zoom.svg'
import hudFist from '../assets/hud/gesture-fist.svg'
import bg from '../assets/hud/controls-bg.svg'
import frame from '../assets/hud/controls-frame.svg'
import brackets from '../assets/hud/controls-brackets.svg'
import rule from '../assets/hud/controls-rule.svg'

const ROWS = {
  house: [
    ['pinch', 'Pinch', 'select'],
    ['drag', 'Pinch + move', 'rotate'],
    ['zoom', 'Move closer', 'zoom'], // the hand nearer to the camera (hands/config.js HANDS.zoom)
    ['fist', 'Fist + move', 'drag'],
  ],
  picker: [['pinch', 'Pinch', 'select']],
}

// for: 'house' | 'picker'
export function Controls({ for: screen }) {
  if (screen === 'house') return <HouseControls />
  return (
    <dl className="controls controls--inline" aria-label="How to move around">
      {ROWS.picker.map(([icon, how, what]) => (
        <div key={how} className="controls__row">
          <span className="controls__icon" aria-hidden="true">
            <GestureIcon name={icon} />
          </span>
          <dt>{how}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  )
}

function HouseControls() {
  const rows = ROWS.house
  return (
    <section className="hud-controls" aria-label="How to move around">
      <img className="hud-controls__brackets" src={brackets} alt="" />
      <img className="hud-controls__frame" src={frame} alt="" />
      <span className="hud-controls__caption" aria-hidden="true">
        Controls
      </span>
      <span className="hud-controls__caption hud-controls__caption--count" aria-hidden="true">
        {rows.length} gestures
      </span>
      <dl className="hud-controls__panel" style={{ backgroundImage: `url("${bg}")` }}>
        {rows.map(([icon, how, what], i) => (
          <div key={how} className="hud-controls__row">
            {i > 0 && <img className="hud-controls__rule" src={rule} alt="" />}
            <span className="hud-controls__number" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <HudIcon name={icon} />
            <dt>{how}</dt>
            <dd>{what}</dd>
            <i className="hud-dashes" style={{ '--dashes': 10, '--step': '0.8125rem' }} aria-hidden="true" />
          </div>
        ))}
      </dl>
    </section>
  )
}

// The panel's icons: the designers' whole icons (cut box and glyph); the drag
// one is the cut box with the hand and its four arrows in it.
const HUD_ICONS = { pinch: hudPinch, zoom: hudZoom, fist: hudFist }
function HudIcon({ name }) {
  if (HUD_ICONS[name]) return <img className="hud-controls__icon" src={HUD_ICONS[name]} alt="" />
  return (
    <span className="hud-controls__icon hud-controls__icon--drag" aria-hidden="true">
      <img src={hudCut} alt="" />
      <DragIcon />
    </span>
  )
}

// Sizes in design pixels (1080p), turned into rem so they follow the screen.
const px = (n) => `${n / 16}rem`

function GestureIcon({ name }) {
  if (name === 'pinch') return <img src={pinch} alt="" style={{ width: px(17), height: px(25) }} />
  if (name === 'zoom') return <img src={zoom} alt="" style={{ width: px(22), height: px(22) }} />
  if (name === 'fist') return <img src={fist} alt="" style={{ width: px(22), height: px(22) }} />
  return <DragIcon />
}

// The drag icon is a hand with four small arrows around it, placed as in the design.
const DRAG_ARROWS = [
  { src: dragArrow1, left: 20.12, top: 2.03, box: [5.665, 5.663], size: [4.955, 4.952], inset: '-15.14% -15.13%', rotate: 8.95, flip: false },
  { src: dragArrow2, left: 3.34, top: 16.46, box: [5.861, 5.864], size: [4.955, 4.952], inset: '-15.14% -15.13%', rotate: 101.8, flip: true },
  { src: dragArrow3, left: 0, top: 20.15, box: [4.351, 4.351], size: [3.677, 3.677], inset: '-20.4%', rotate: 101.8, flip: true },
  { src: dragArrow4, left: 24.73, top: 0, box: [4.165, 4.164], size: [3.677, 3.677], inset: '-20.4%', rotate: -81.78, flip: true },
]

function DragIcon() {
  return (
    <span className="drag-icon" style={{ width: px(28.9), height: px(24.5) }}>
      <img src={dragHand} alt="" style={{ left: px(6.97), top: px(0.93), width: px(15.825), height: px(23.272) }} />
      {DRAG_ARROWS.map((a) => (
        <span key={a.src} className="drag-icon__arrow" style={{ left: px(a.left), top: px(a.top), width: px(a.box[0]), height: px(a.box[1]) }}>
          <span style={{ width: px(a.size[0]), height: px(a.size[1]), rotate: `${a.rotate}deg`, scale: a.flip ? '1 -1' : undefined }}>
            <span className="drag-icon__fill" style={{ inset: a.inset }}>
              <img src={a.src} alt="" />
            </span>
          </span>
        </span>
      ))}
    </span>
  )
}
