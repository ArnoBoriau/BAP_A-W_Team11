// On the left of the house, halfway down: which floor you look at (Figma,
// BAP - Design, "Process" 788:1208 and its "Floors extra" 788:1326). A button
// per view (config/room.js VIEWS), each going straight there, from anywhere:
//   ↑      Floor 1   the upper floor
//   house  Outside   the whole house from outside
//   ↓      Floor 0   the ground floor
// Square buttons with cut corners, each in a thin frame, its name and height
// beside it; a ruler with "LEVEL 3" along the left. The view you're in is
// filled agora. blue and hatched, its name white and bold; pressing it again
// glides back to it. The storeys above the one you look at are hidden and
// their walls fold down. Big enough to press with a pinch.

import { OUTSIDE_ID } from '../config/room'
import button from '../assets/hud/floor-button.svg'
import buttonCurrent from '../assets/hud/floor-button-current.svg'
import hatch from '../assets/hud/floor-hatch.svg'
import frame from '../assets/hud/floor-frame.svg'
import rail from '../assets/hud/level-rail.svg'

const BUTTONS = [
  { id: 'floor-upper', name: 'Floor 1', height: '+2.80 m', label: 'Upper floor', icon: 'M12 21V3M4 11l8-8 8 8' },
  { id: OUTSIDE_ID, name: 'Outside', height: '±0.00 m', label: 'Outside', icon: 'M2 11.5 12 3l10 8.5M4.5 9.5V21h5.5v-6.5h4V21h5.5V9.5M16.5 5.5V3h2.5v4.6' },
  { id: 'floor-ground', name: 'Floor 0', height: '−0.30 m', label: 'Ground floor', icon: 'M12 3v18M4 13l8 8 8-8' },
]

export function FloorButtons({ current, onChange }) {
  return (
    <nav className="floors" aria-label="Floors">
      <span className="floors__level" aria-hidden="true">
        Level {BUTTONS.length}
      </span>
      <img className="floors__rail" src={rail} alt="" />
      {BUTTONS.map(({ id, name, height, label, icon }) => {
        const here = id === current
        return (
          <div key={id} className="floors__row" data-current={here}>
            <img className="floors__frame" src={frame} alt="" />
            <button type="button" className="floors__button" aria-current={here ? 'true' : undefined} aria-label={label} onClick={() => onChange(id)}>
              <img className="floors__shape" src={here ? buttonCurrent : button} alt="" />
              {here && <img className="floors__hatch" src={hatch} alt="" />}
              <svg className="floors__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
            </button>
            <span className="floors__name" aria-hidden="true">
              {name}
              <small>{height}</small>
              <i className="hud-dashes" style={{ '--dashes': 5 }} />
            </span>
          </div>
        )
      })}
    </nav>
  )
}
