// The waiting screen's pulse (Figma, BAP - Design, "Pulse" in 731:16125 and
// "Pulse 2" 731:16994): a scanner target that breathes. Two layer stacks on
// one centre: calm (thin rings, crosshair, a dotted tick ring, a dot) and lit
// (the same rings tighter, a blue glow and a grid of dots in the middle). The
// lit one swells in and out over the calm one (index.css .pulse), the tick
// rings turn slowly. Every layer is the design's own picture
// (assets/hud/waiting), at its size in px of the 1080p design.
//
// progress (0…1, or null): the ring round it that fills while the camera makes
// sure you're there (WaitingScreen.jsx writes --progress straight to it).

import { forwardRef } from 'react'
import calm13 from '../assets/hud/waiting/calm/e13.svg'
import calm14 from '../assets/hud/waiting/calm/e14.svg'
import calm15 from '../assets/hud/waiting/calm/e15.svg'
import calm16 from '../assets/hud/waiting/calm/e16.svg'
import calm17 from '../assets/hud/waiting/calm/e17.svg'
import calm18 from '../assets/hud/waiting/calm/e18.svg'
import calm19 from '../assets/hud/waiting/calm/e19.png'
import calm20 from '../assets/hud/waiting/calm/e20.svg'
import calm21 from '../assets/hud/waiting/calm/e21.svg'
import calm22 from '../assets/hud/waiting/calm/e22.svg'
import calm23 from '../assets/hud/waiting/calm/e23.svg'
import calmTicks from '../assets/hud/waiting/calm/v7.svg'
import calmCross from '../assets/hud/waiting/calm/v8.svg'
import lit23 from '../assets/hud/waiting/glow/e23.svg'
import lit24 from '../assets/hud/waiting/glow/e24.svg'
import lit25 from '../assets/hud/waiting/glow/e25.svg'
import lit26 from '../assets/hud/waiting/glow/e26.svg'
import lit27 from '../assets/hud/waiting/glow/e27.svg'
import lit28 from '../assets/hud/waiting/glow/e28.svg'
import lit29 from '../assets/hud/waiting/glow/e29.svg'
import lit30 from '../assets/hud/waiting/glow/e30.png'
import lit31 from '../assets/hud/waiting/glow/e31.svg'
import lit32 from '../assets/hud/waiting/glow/e32.svg'
import lit33 from '../assets/hud/waiting/glow/e33.svg'
import lit34 from '../assets/hud/waiting/glow/e34.svg'
import litTicks from '../assets/hud/waiting/glow/v9.svg'
import litCross from '../assets/hud/waiting/glow/v10.svg'
import litGrid from '../assets/hud/waiting/glow/v11.svg'

// [picture, width, height, x, y from the centre, class]: in the design's
// order (bottom first), sizes as drawn there.
const CALM = [
  [calm23, 595.591, 595.591],
  [calm13, 109.593, 109.593],
  [calm14, 194.677, 194.677],
  [calm15, 279.762, 279.762],
  [calm16, 364.846, 364.846],
  [calm17, 441.422, 441.422],
  [calm18, 365.863, 365.863],
  [calm19, 246.745, 246.745],
  [calm20, 153.152, 153.152],
  [calmTicks, 212.711, 212.711, 0, 0, 'pulse__turn'],
  [calmCross, 425.422, 425.422],
  [calm21, 38.288, 38.288],
  [calm22, 30.4643, 30.4643],
]
const LIT = [
  [lit23, 514.657, 514.657],
  [lit24, 96.8746, 96.8746],
  [lit25, 170.397, 170.397],
  [lit26, 243.919, 243.919],
  [lit27, 317.442, 317.442],
  [lit28, 383.612, 383.612],
  [lit29, 319.146, 319.146],
  [lit30, 216.215, 216.215],
  [lit31, 135.34, 135.34],
  [litTicks, 186.806, 186.806, 0, 0, 'pulse__turn pulse__turn--back'],
  [litCross, 370.612, 370.612],
  [lit32, 201.425, 256.567, -58.39, -3.68],
  [lit33, 178.397, 288.681],
  [litGrid, 136.633, 235.304, -1.17, 1.14],
  [lit34, 42.7045, 42.7045],
]

const rem = (px) => `${px / 16}rem`

function Layers({ layers }) {
  return layers.map(([src, w, h, x = 0, y = 0, className], i) => (
    <img
      key={i}
      className={className}
      src={src}
      alt=""
      style={{ width: rem(w), height: rem(h), left: rem(x - w / 2), top: rem(y - h / 2) }}
    />
  ))
}

export const Pulse = forwardRef(function Pulse({ progress = false }, ref) {
  return (
    <div className="pulse" aria-hidden="true">
      <div className="pulse__calm">
        <Layers layers={CALM} />
      </div>
      <div className="pulse__lit">
        <Layers layers={LIT} />
      </div>
      {progress && (
        <svg ref={ref} className="pulse__progress" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="48" pathLength="1" />
          <circle cx="50" cy="50" r="48" pathLength="1" />
        </svg>
      )}
    </div>
  )
})
