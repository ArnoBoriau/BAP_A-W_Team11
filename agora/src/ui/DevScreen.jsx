// Dev mode (?screen=dev, from the launcher): the house on its own, to test
// the surfaces fast. No other hall, no network, no presence, no waiting, no
// text: you always place, anywhere in the house, and the next material is
// there the moment you've placed one.
//
// The room in focus decides what you see (as in the game: the storeys above
// it hidden, the other rooms' walls folded down); it follows where you place,
// or jump to one:
//   click a surface   place the material you hold (the swatch, bottom left);
//                     the focus moves to that surface's room
//   1–9 / 0           the rooms in turn order / the outside
//   ← →               the previous / next room
//   space             another material
//   R                 start the house again
//   F                 fullscreen

import { useCallback, useEffect, useState } from 'react'
import { MATERIALS, MATERIALS_BY_ID } from '../config/materials'
import { AREAS, DEFAULT_GLAZING, DEFAULT_ROOM_CONFIG, SURFACES, SURFACES_BY_ID, areaFocusId } from '../config/room'
import { applyPlacement, fits, initialGame } from '../state/game'
import { RoomScene } from '../scene/RoomScene'
import { swatchStyle } from './swatch'

const EMPTY = { ...initialGame, config: DEFAULT_ROOM_CONFIG, glazing: DEFAULT_GLAZING }

// A random material that fits somewhere in the house (not the one you just had).
function deal(game, previous) {
  const usable = MATERIALS.filter((m) => m.id !== previous && SURFACES.some((s) => fits(game, m, s)))
  return usable[Math.floor(Math.random() * usable.length)]?.id ?? previous
}

export function DevScreen() {
  const [game, setGame] = useState(EMPTY)
  const [materialId, setMaterialId] = useState(() => deal(EMPTY, null))
  const [areaIndex, setAreaIndex] = useState(0) // into AREAS: the rooms, then the outside
  const material = MATERIALS_BY_ID[materialId]
  const area = AREAS[areaIndex]

  const place = useCallback(
    (surfaceId) => {
      const next = { ...game, ...applyPlacement(game, surfaceId, materialId) }
      setGame(next)
      setMaterialId(deal(next, materialId))
      setAreaIndex(AREAS.findIndex((a) => a.id === SURFACES_BY_ID[surfaceId].roomId))
    },
    [game, materialId],
  )

  useEffect(() => {
    document.title = 'Dev mode'
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const key = e.key.toLowerCase()
      const step = (by) => setAreaIndex((i) => (i + by + AREAS.length) % AREAS.length)
      if (key === ' ') {
        e.preventDefault()
        setMaterialId((id) => deal(game, id))
      } else if (key === 'arrowright') step(1)
      else if (key === 'arrowleft') step(-1)
      else if (key === '0') setAreaIndex(AREAS.length - 1) // the outside
      else if (/^[1-9]$/.test(key) && Number(key) <= AREAS.length - 1) setAreaIndex(Number(key) - 1)
      else if (key === 'r') {
        setGame(EMPTY)
        setMaterialId(deal(EMPTY, null))
      } else if (key === 'f') {
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game])

  return (
    <main className="app">
      <div className="viewport">
        <RoomScene
          config={game.config}
          glazing={game.glazing}
          focusId={areaFocusId(area.id)}
          onSelect={place}
          canSelect={(s) => !!material && fits(game, material, s)}
          sidePanel={false}
        />
      </div>
      {material && <span className="dev__swatch" style={swatchStyle(material)} aria-hidden="true" />}
    </main>
  )
}
