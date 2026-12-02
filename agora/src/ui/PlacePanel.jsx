// The placer's screen, laid over the room (the designers' wireframes, "It's
// your turn to design"). The house fills the screen; around it, only what
// matters:
//
//   top, centred     → the small line and the title: the room you design
//   right, centred   → the material you got (several: choose one)
//   bottom, centred  → Confirm; while the material is on its way, a dark bar
//                      "Waiting for a material" instead
//   bottom left      → how to move around: drag, scroll, click / pinch
//
// You pick the part by clicking (or pinching) it in the house; the room
// previews the material there, and Confirm places it.
// The selection is owned by the screen (App.jsx) so the room can preview it.

import { MATERIALS_BY_ID } from '../config/materials'
import { OUTSIDE_ID, SURFACES_BY_ID } from '../config/room'
import { useGame } from '../state/GameState'
import { isFinished, turnRoom } from '../state/game'
import { swatchStyle } from './swatch'

const CONTROLS = [
  ['Pinch and move', 'Turn the house'],
  ['Scroll', 'Look closer'],
  ['Pinch', 'Choose a part'],
]

export function PlacePanel({ selection }) {
  const { game } = useGame()
  if (isFinished(game)) {
    return (
      <header className="place__head">
        <h1 className="place__title">Together you finished this house. A new one is starting next door</h1>
      </header>
    )
  }

  const area = turnRoom(game)
  // "in the kitchen", but just "outside"
  const where = area.id === OUTSIDE_ID ? 'outside' : `in the ${area.label.toLowerCase()}`
  const placing = game.phase === 'place'
  return (
    <>
      <header className="place__head">
        <span className="place__eyebrow">They sent you a material</span>
        <h1 className="place__title">Where would you place it {where}?</h1>
      </header>
      {placing && <Materials selection={selection} />}
      <div className="place__action">{placing ? <Confirm selection={selection} /> : <Waiting />}</div>
      <dl className="controls" aria-label="How to move around">
        {CONTROLS.map(([how, what]) => (
          <div key={how}>
            <dt>{how}</dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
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
        const body = (
          <>
            <span className="place__swatch" style={swatchStyle(m)} />
            <span className="place__material">{m.label}</span>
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
