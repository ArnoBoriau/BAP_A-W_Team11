// On the left of the house, halfway down: which floor you look at (the
// wireframe in Figma, BAP - Design, "Up or down", in our own style). One
// panel with two buttons:
//   up / down   a storey up or down; up from the top storey is the whole
//               house from outside (config/room.js VIEWS: ground, upper, outside)
// and under it a panel with one: outside, straight to the whole house.
// A button you can't use (or a view you're already in) is dimmed.
// The storeys above the one you look at are hidden and its walls fold down.
// Big enough to press with a pinch.

import { OUTSIDE_ID, VIEWS } from '../config/room'

export function FloorButtons({ current, onChange }) {
  const i = VIEWS.findIndex((v) => v.id === current)
  const up = VIEWS[i + 1]
  const down = VIEWS[i - 1]
  const outside = current === OUTSIDE_ID
  return (
    <nav className="floors" aria-label="Floors">
      <div className="floors__pill">
        <button type="button" className="floors__button" disabled={!up} onClick={() => onChange(up.id)} aria-label="Floor up">
          Up
        </button>
        <button type="button" className="floors__button" disabled={!down} onClick={() => onChange(down.id)} aria-label="Floor down">
          Down
        </button>
      </div>
      <div className="floors__pill">
        <button type="button" className="floors__button" disabled={outside} onClick={() => onChange(OUTSIDE_ID)}>
          Outside
        </button>
      </div>
    </nav>
  )
}
