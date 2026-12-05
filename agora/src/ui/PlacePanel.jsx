// The placer's screen, laid over the room (the designers' wireframes, "It's
// your turn to design"). The house fills the screen; around it, only what
// matters:
//
//   top, centred     → the small line and the title
//   right, centred   → the material you got: its texture, name and a small line
//                      (several: choose one)
//   bottom, centred  → Confirm; while the material is on its way, a dark bar
//                      "Waiting for a material" instead
//   bottom right     → how to move around (Controls.jsx)
//   left, centred    → the floor buttons (FloorButtons.jsx, from App.jsx)
//
// You pick the part by clicking (or pinching) it anywhere in the house; the house
// previews the material there, and Confirm places it.
// The selection is owned by the screen (App.jsx) so the room can preview it.

import { MATERIALS_BY_ID } from '../config/materials'
import { SURFACES_BY_ID } from '../config/room'
import { useGame } from '../state/GameState'
import { isFinished } from '../state/game'
import { CATEGORIES_BY_ID } from '../config/categories'
import { fitsLabel, swatchStyle } from './swatch'
import { Controls } from './Controls'

export function PlacePanel({ selection }) {
  const { game } = useGame()
  if (isFinished(game)) {
    return (
      <header className="place__head">
        <h1 className="place__title">Together you finished this house. A new one is starting next door</h1>
      </header>
    )
  }

  const placing = game.phase === 'place'
  return (
    <>
      <header className="place__head">
        <span className="place__eyebrow">They sent you a material</span>
        <h1 className="place__title">Where would you place it?</h1>
      </header>
      {placing && <Materials selection={selection} />}
      <div className="place__action">{placing ? <Confirm selection={selection} /> : <Waiting />}</div>
      <Controls for="house" />
    </>
  )
}

// On the right: the material(s) that arrived. One: just shown. Several: tap one.
function Materials({ selection }) {
  const { game } = useGame()
  const several = game.materialIds.length > 1 // one: nothing to choose, App.jsx picks it
  return (
    <div className="place__materials">
      {game.materialIds.map((id) => {
        const m = MATERIALS_BY_ID[id]
        // As in the design (Figma 610:7850): the texture big, its name and a small line under it.
        const body = (
          <>
            <span className="place__swatch" style={swatchStyle(m)} />
            <span className="place__text">
              <span className="place__material">{m.label}</span>
              <span className="place__note">{materialNote(m)}</span>
            </span>
          </>
        )
        return several ? (
          <button
            key={id}
            type="button"
            className="place__card"
            aria-pressed={id === selection.materialId}
            data-chosen={id === selection.materialId}
            onClick={() => selection.chooseMaterial(id)}
          >
            {body}
          </button>
        ) : (
          <div key={id} className="place__card" data-chosen="true">
            {body}
          </div>
        )
      })}
    </div>
  )
}

// Under the name: its category and where it fits ("Wood • Floor only").
function materialNote(material) {
  return [CATEGORIES_BY_ID[material.categories[0]].label, fitsLabel(material)].filter(Boolean).join(' • ')
}

function Confirm({ selection }) {
  const { placeMaterial } = useGame()
  const material = selection.materialId ? MATERIALS_BY_ID[selection.materialId] : null
  const surface = selection.surfaceId ? SURFACES_BY_ID[selection.surfaceId] : null
  return (
    <button
      type="button"
      className="primary primary--action"
      disabled={!material || !surface}
      onClick={() => placeMaterial(material.id, surface.id)}
    >
      Place it here
    </button>
  )
}

function Waiting() {
  return (
    <p className="place__waiting" role="status">
      They’re choosing something for you. Take a look around
      <span className="waiting__dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </p>
  )
}
