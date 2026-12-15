// The background of the "between" screens (Figma 1003:64946, 1003:66736,
// 1003:68023): the dark, a vignette, a soft band of light, fine scanlines and
// dots, and the two bands of drifting pixels of the scanner screen
// (MaterialLaser.jsx's Drift: the same ones, so they carry on from it). No
// number columns or bars: those belong to the picker.
//
// startedAt: the clock the drifting pixels run on (performance.now() of a
// moment). drift: false = not drawn yet (the scanner has them until it's over).

import fxLines from '../assets/hud/picker/fx-lines.svg'
import fxDots from '../assets/hud/picker/fx-dots.svg'
import glow from '../assets/hud/picker/glow.svg'
import { Drift } from './MaterialLaser'

const rem = (px) => `${px / 16}rem`
const at = (x, y, w, h) => ({ left: rem(x), top: rem(y), width: rem(w), height: rem(h) })

export function DriftBackdrop({ startedAt, drift = true }) {
  return (
    <div className="pick__backdrop" aria-hidden="true">
      <i className="pick__fx pick__vignette" />
      <i className="pick__fx" style={{ ...at(0, 300, 1920, 170), background: 'linear-gradient(rgba(158,197,255,0), rgba(158,197,255,0.1), rgba(158,197,255,0))' }} />
      <img className="pick__fx" src={fxLines} alt="" style={at(0, 0, 1920, 1081)} />
      <img className="pick__fx" src={fxDots} alt="" style={at(0, 0, 1918, 1076)} />
      <img className="pick__fx" src={glow} alt="" style={at(-115.9, -75.53, 2151.8, 1231.06)} />
      {drift && <Drift startedAt={startedAt} />}
    </div>
  )
}
