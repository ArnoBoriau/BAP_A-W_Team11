// How to move around: a gesture, its icon, then what it does (Figma, BAP -
// Design, node 650:510). On the placer's screen at the bottom right over the
// house, under the material cards (PlacePanel.jsx), in the giver's picker at the right under the cards
// (GiveScreen.jsx), so the hand is explained on both.
// The icons are the designer's (src/assets/gestures).

import pinch from '../assets/gestures/pinch.svg'
import dragHand from '../assets/gestures/drag-hand.svg'
import dragArrow1 from '../assets/gestures/drag-arrow-1.svg'
import dragArrow2 from '../assets/gestures/drag-arrow-2.svg'
import dragArrow3 from '../assets/gestures/drag-arrow-3.svg'
import dragArrow4 from '../assets/gestures/drag-arrow-4.svg'
import zoom from '../assets/gestures/zoom.svg'
import fist from '../assets/gestures/fist.svg'

const ROWS = {
  house: [
    ['pinch', 'Pinch', 'select'],
    ['drag', 'Drag', 'rotate'],
    ['zoom', 'Scroll', 'zoom'], // no hand gesture for zoom yet
    ['fist', 'Fist', 'drag'],
  ],
  picker: [['pinch', 'Pinch', 'select']],
}

// for: 'house' | 'picker'
export function Controls({ for: screen }) {
  const inline = screen === 'picker'
  return (
    <dl className={inline ? 'controls controls--inline' : 'controls'} aria-label="How to move around">
      {ROWS[screen].map(([icon, how, what]) => (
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
