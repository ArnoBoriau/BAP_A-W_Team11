// On the left of the house, halfway down: which floor you look at.
//   ▲ / ▼     a storey up or down; up from the top storey is the whole house
//             from outside (config/room.js VIEWS: ground, upper, outside)
//   Outside   straight to the whole house
// The storeys above the one you look at are hidden and its walls fold down,
// as for a room on it. Big enough to press with a pinch. Looking around
// only: you still place in the turn's room. A new turn follows its room
// again (App.jsx).

import { OUTSIDE_ID, VIEWS, VIEWS_BY_ID } from '../config/room'

export function FloorButtons({ current, onChange }) {
  const i = VIEWS.findIndex((v) => v.id === current)
  const up = VIEWS[i + 1]
  const down = VIEWS[i - 1]
  return (
    <nav className="floors" aria-label="Floors">
      <button type="button" className="floors__step" disabled={!up} onClick={() => onChange(up.id)} aria-label="Floor up">
        <Chevron up />
      </button>
      <span className="floors__current">{VIEWS_BY_ID[current]?.label}</span>
      <button type="button" className="floors__step" disabled={!down} onClick={() => onChange(down.id)} aria-label="Floor down">
        <Chevron />
      </button>
      <button
        type="button"
        className="floors__outside"
        aria-pressed={current === OUTSIDE_ID}
        onClick={() => onChange(OUTSIDE_ID)}
      >
        Outside
      </button>
    </nav>
  )
}

function Chevron({ up = false }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={up ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} />
    </svg>
  )
}
