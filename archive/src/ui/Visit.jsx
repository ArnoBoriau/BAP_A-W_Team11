// Visiting a house: look around it, floor by floor, and go back through how it
// was built. The strip below is its moves: drag along it, or press play.
// Clicking a part of the house tells what it is and who chose it.

import { useEffect, useMemo, useState } from 'react'
import { dateOf, houseAt, placeOf, timeOf, whoOf } from '../data/houses'
import { MATERIALS_BY_ID } from '../house/config/materials'
import { OUTSIDE_ID, SURFACES_BY_ID, viewOf } from '../house/config/room'
import { FloorButtons } from '../house/ui/FloorButtons'
import { swatchStyle } from '../house/ui/swatch'
import { HouseScene } from '../scene/HouseScene'
import { Strip } from './Strip'

const PLAY_MS = 20000 // the whole house being built, about
const MOVE_MS = [120, 900] // min, max per move

export function Visit({ house, previous, next }) {
  const { moves } = house
  const total = moves.length
  const [step, setStep] = useState(total) // how many moves have happened
  const [playing, setPlaying] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  // n counts the presses, so pressing the same view again glides back to it
  const [view, setView] = useState({ id: OUTSIDE_ID, n: 0 })

  const look = useMemo(() => houseAt(house, step), [house, step])

  useEffect(() => {
    if (!playing) return
    const pace = Math.min(MOVE_MS[1], Math.max(MOVE_MS[0], PLAY_MS / total))
    const timer = setTimeout(() => {
      setStep(step + 1)
      if (step + 1 >= total) setPlaying(false)
    }, pace)
    return () => clearTimeout(timer)
  }, [playing, step, total])

  const play = () => {
    setSelectedId(null)
    if (!playing && step >= total) setStep(0)
    setPlaying(!playing)
  }
  const goTo = (n) => {
    setPlaying(false)
    setSelectedId(null)
    setStep(n)
  }
  // Let go of the strip: look at the floor that move was on.
  const lookAtStep = () => {
    if (step < 1) return
    const id = step < total ? viewOf(SURFACES_BY_ID[moves[step - 1].surfaceId].roomId) : OUTSIDE_ID
    setView((v) => (v.id === id ? v : { id, n: v.n + 1 }))
  }
  const select = (id) => {
    setPlaying(false)
    setSelectedId(id === selectedId ? null : id)
  }

  // The move to tell about: how the clicked part got its material, or the one
  // the strip is at. The finished house says nothing until you ask.
  const move = selectedId
    ? moves.slice(0, step).findLast((m) => m.surfaceId === selectedId)
    : step < total || playing
      ? moves[step - 1]
      : null

  return (
    <main className="visit">
      <div className="visit__stage">
        <HouseScene {...look} view={view} selectedId={move?.surfaceId} onSelect={select} />
      </div>

      <header className="visit__head">
        <a className="chip" href="#/">
          ← The street
        </a>
        <div className="visit__title">
          <h1>House {house.number}</h1>
          <p className="eyebrow">
            {dateOf(house.startedAt)}, {timeOf(house.startedAt)}
          </p>
        </div>
        <nav className="visit__others" aria-label="Other houses">
          {previous && (
            <a className="chip" href={`#/${previous.number}`} aria-label={`House ${previous.number}`}>
              ← {previous.number}
            </a>
          )}
          {next && (
            <a className="chip" href={`#/${next.number}`} aria-label={`House ${next.number}`}>
              {next.number} →
            </a>
          )}
        </nav>
      </header>

      <footer className="visit__foot">
        <div className="visit__row">
          <div className="card" aria-live={playing ? 'off' : 'polite'}>
            {move ? <Told move={move} /> : <About house={house} selectedId={selectedId} />}
          </div>
          <FloorButtons current={view.id} onChange={(id) => setView((v) => ({ id, n: v.n + 1 }))} />
        </div>
        <div className="timeline">
          <button type="button" className="timeline__play" onClick={play} aria-label={playing ? 'Pause' : 'Watch it being built'}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4.5v15l12-7.5z'} />
            </svg>
          </button>
          <div className="timeline__track">
            <Strip moves={moves} step={step} />
            <input
              type="range"
              min={0}
              max={total}
              value={step}
              onChange={(e) => goTo(Number(e.target.value))}
              onPointerUp={lookAtStep}
              onKeyUp={(e) => e.key !== 'Tab' && lookAtStep()}
              aria-label="How the house was built"
              aria-valuetext={`${step} of ${total} materials placed`}
            />
          </div>
          <span className="timeline__count" aria-hidden="true">
            {step}/{total}
          </span>
        </div>
      </footer>
    </main>
  )
}

function Told({ move }) {
  const material = MATERIALS_BY_ID[move.materialId]
  return (
    <>
      <span className="card__swatch" style={swatchStyle(material)} />
      <div>
        <p className="card__title">{material.label}</p>
        <p>{placeOf(move)}</p>
        <p className="card__meta">
          {whoOf(move)}
          {move.at && `, ${timeOf(new Date(move.at))}`}
        </p>
      </div>
    </>
  )
}

// Nothing to tell about a move: the house itself, or the part you clicked
// that nobody gave a material.
function About({ house, selectedId }) {
  if (selectedId) {
    return (
      <div>
        <p className="card__title">{placeOf({ surfaceId: selectedId })}</p>
        <p className="card__meta">Not filled in yet</p>
      </div>
    )
  }
  const { length } = house.moves
  return (
    <div>
      <p className="card__title">
        {length} {length === 1 ? 'material' : 'materials'} placed
      </p>
      <p>{house.finished ? 'Finished at the event' : 'Left unfinished'}</p>
      <p className="card__meta">Click a part of the house to see who chose it</p>
    </div>
  )
}
