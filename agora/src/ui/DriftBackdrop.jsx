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
const span = (x, y, w, h) => (x <= 0 && w >= 1900 ? { left: 0, top: rem(y), width: '100%', ...(h != null && { height: rem(h) }) } : at(x, y, w, h))

export function DriftBackdrop({ startedAt, drift = true }) {
  return (
    <div className="pick__backdrop" aria-hidden="true">
      <i className="pick__fx pick__vignette" />
      <i className="pick__fx" style={{ ...span(0, 300, 1920, 170), background: 'linear-gradient(rgba(158,197,255,0), rgba(158,197,255,0.1), rgba(158,197,255,0))' }} />
      <img className="pick__fx" src={fxLines} alt="" style={{ ...span(0, 0, 1920, 1081), height: '100%' }} />
      <img className="pick__fx" src={fxDots} alt="" style={{ ...span(0, 0, 1918, 1076), height: '100%' }} />
      <img className="pick__fx" src={glow} alt="" style={{ left: '-6%', top: '-7%', width: '112%', height: '114%' }} />
      {drift && <Drift startedAt={startedAt} />}
    </div>
  )
}
