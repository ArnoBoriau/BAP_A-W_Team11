// On the left of the house, halfway down: which floor you look at (Figma,
// BAP - Design, node 610:7857). One round pill with a button per view
// (config/room.js VIEWS), each going straight there, from anywhere:
//   ↑      the upper floor
//   house  the whole house from outside
//   ↓      the ground floor
// The view you're in is filled agora. blue; pressing it again glides back to it.
// The storeys above the one you look at are hidden and its walls fold down.
// Big enough to press with a pinch.

import { OUTSIDE_ID } from '../config/room'

const BUTTONS = [
  { id: 'floor-upper', label: 'Upper floor', icon: 'M12 21V3M4 11l8-8 8 8' },
  { id: OUTSIDE_ID, label: 'Outside', icon: 'M2 11.5 12 3l10 8.5M4.5 9.5V21h5.5v-6.5h4V21h5.5V9.5M16.5 5.5V3h2.5v4.6' },
  { id: 'floor-ground', label: 'Ground floor', icon: 'M12 3v18M4 13l8 8 8-8' },
]

export function FloorButtons({ current, onChange }) {
  return (
    <nav className="floors" aria-label="Floors">
      {BUTTONS.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          className="floors__button"
          aria-current={id === current ? 'true' : undefined}
          aria-label={label}
          onClick={() => onChange(id)}
        >
          <svg className="floors__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d={icon} />
          </svg>
        </button>
      ))}
    </nav>
  )
}
