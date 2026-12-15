// The placer's screen, laid over the room (Figma, BAP - Design, "Process"
// 788:1160). The house fills the screen; around
// it, a HUD with only what matters, on a shade that darkens the screen's edges
// (the house is light, the HUD is made for the design's dark scene):
//
//   top left         → the logo
//   bottom left      → the title, big, a dashed rule over it and a ruler under it:
//                      "Where will you place it?", or while the material is on
//                      its way, "Take a look around the house"
//   right, centred   → the material you got: its texture, name and a small line,
//                      on the HUD's dark cut-corner card (several: choose one)
//   bottom, centred  → Place it here, the picker's Send button (while the material is on its way: the status
//                      bar, WaitingBar below, drawn by App.jsx so it's there
//                      during the reveal already)
//   bottom right     → how to move around (Controls.jsx)
//   left, centred    → the floor buttons (FloorButtons.jsx, from App.jsx)
//
// You pick the part by clicking (or pinching) it anywhere in the house; the house
// previews the material there, and Confirm places it.
// The selection is owned by the screen (App.jsx) so the room can preview it.

import { useState } from 'react'
import { MATERIALS_BY_ID } from '../config/materials'
import { SURFACES_BY_ID } from '../config/room'
import { useGame } from '../state/store'
import { isFinished } from '../state/game'
import { CATEGORIES_BY_ID } from '../config/categories'
import { swatchStyle } from './swatch'
import { Controls } from './Controls'
import { MaterialInfo } from './MaterialInfo'
import titleRuler from '../assets/hud/title-ruler.svg'
import statusBg from '../assets/hud/status-bg.svg'
import statusRuler from '../assets/hud/status-ruler.svg'
import applyCheck from '../assets/hud/apply-check.svg'
import { Logo } from './Logo'

// What every version of the screen has: the shade over the room's edges, the logo.
function Frame() {
  return (
    <>
      <div className="place__shade" aria-hidden="true" />
      <Logo />
    </>
  )
}

export function PlacePanel({ selection }) {
  const game = useGame((s) => s.game)
  if (isFinished(game)) {
    return (
      <>
        <Frame />
        <Title text={"Together you built this house.\nNext door awaits"} />
      </>
    )
  }

  const placing = game.phase === 'place'
  return (
    <>
      <Frame />
      <Title text={placing ? 'Where will you\nplace it?' : 'Take a look\naround the house'} />
      {placing && <Materials selection={selection} />}
      {placing && (
        <div className="place__action">
          <Confirm selection={selection} />
        </div>
      )}
      <Controls for="house" />
    </>
  )
}

// On the right: the material(s) that arrived. One: just shown. Several: tap one.
function Materials({ selection }) {
  const game = useGame((s) => s.game)
  const several = game.materialIds.length > 1 // one: nothing to choose, App.jsx picks it
  const [open, setOpen] = useState(null)
  return (
    <>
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
        return (
          <div key={id} className="place__item">
            {several ? (
              <button
                type="button"
                className="place__card"
                aria-pressed={id === selection.materialId}
                data-chosen={id === selection.materialId}
                onClick={() => (id === selection.materialId ? setOpen(id) : selection.chooseMaterial(id))}
              >
                {body}
              </button>
            ) : (
              <button type="button" className="place__card" data-chosen="true" onClick={() => setOpen(id)}>
                {body}
              </button>
            )}
            <button type="button" className="place__expand" aria-label={`More about ${m.label}`} onClick={() => setOpen(id)}>
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <path className="place__expand-box" d="M 12.4 0.75 L 47.25 0.75 L 47.25 35.6 L 35.6 47.25 L 0.75 47.25 L 0.75 12.4 Z" />
                <path
                  className="place__expand-arrow"
                  transform="translate(14 14) scale(1.4286)"
                  d="M 8 0 L 14 0 M 14 0 L 14 6 M 14 0 L 8 6 M 6 14 L 0 14 M 0 14 L 0 8 M 0 14 L 6 8"
                />
              </svg>
            </button>
          </div>
        )
      })}
    </div>
    {open && <MaterialInfo material={MATERIALS_BY_ID[open]} onClose={() => setOpen(null)} />}
    </>
  )
}

// Under the name: its category ("Wood").
function materialNote(material) {
  return CATEGORIES_BY_ID[material.categories[0]].label
}

function Confirm({ selection }) {
  const placeMaterial = useGame((s) => s.placeMaterial)
  const material = selection.materialId ? MATERIALS_BY_ID[selection.materialId] : null
  const surface = selection.surfaceId ? SURFACES_BY_ID[selection.surfaceId] : null
  return (
    <button type="button" className="hud-button" disabled={!material || !surface} onClick={() => placeMaterial(material.id, surface.id)}>
      <span className="hud-button__text">Place it here</span>
      <img className="hud-button__icon" src={applyCheck} alt="" />
    </button>
  )
}

// Bottom left: the title, a dashed rule over it, a ruler and a code under it.
function Title({ text }) {
  return (
    <header className="place__head">
      <i className="hud-dashes" style={{ '--dashes': 30, '--step': '0.5625rem' }} aria-hidden="true" />
      <h1 className="place__title">{text}</h1>
      <span className="place__code" aria-hidden="true">
        <img src={titleRuler} alt="" />
        AGORA · DESIGN · 0284
      </span>
    </header>
  )
}

// Waiting for the other hall to choose: the status bar (cut corners, a light
// blue line, a ruler under it), big in the middle of the screen so nobody
// misses it. It comes with the reveal of your last material (ui/Interlude.jsx),
// lower then so the placement in the middle stays visible, and glides up to
// the middle when the reveal ends.
export function WaitingBar({ reveal }) {
  return (
    <div className="place__action place__action--waiting" data-reveal={reveal}>
      <Waiting />
    </div>
  )
}

function Waiting() {
  return (
    <p className="place__waiting" role="status" style={{ backgroundImage: `url("${statusBg}")` }}>
      Waiting for the other hall to choose
      <span className="waiting__dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <img className="place__ruler" src={statusRuler} alt="" />
    </p>
  )
}
