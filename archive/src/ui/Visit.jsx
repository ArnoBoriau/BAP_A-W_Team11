// Visiting a house: the house on the left, to turn around and go through floor
// by floor, and to walk through (as on the street, but only this house); on
// the right, top to bottom, what it is: its name, a few facts, and its
// history, every material placed, first to last. Pick one in the history and you go and stand in front
// of it, the house as it was then. Clicking a part of the house finds it in the
// history. (On a phone, upright: the house on top, the rest under it.)

import { useEffect, useMemo, useRef, useState } from 'react'
import { dateOf, houseAt, placeOf, timeOf, whoOf } from '../data/houses'
import { MATERIALS_BY_ID } from '../house/config/materials'
import { OUTSIDE_ID } from '../house/config/room'
import { FloorButtons } from '../house/ui/FloorButtons'
import { swatchStyle } from '../house/ui/swatch'
import { HouseScene } from '../scene/HouseScene'

export function Visit({ house, previous, next }) {
  const { moves } = house
  const total = moves.length
  const [walking, setWalking] = useState(false)
  const [room, setRoom] = useState(null) // on the walk: the room it's in
  const [picked, setPicked] = useState(null) // a move in the history (its index): the camera goes there
  const [selectedId, setSelectedId] = useState(null) // a part clicked in the house
  // n counts the presses, so pressing the same view again glides back to it
  const [view, setView] = useState({ id: OUTSIDE_ID, n: 0 })

  const step = picked === null ? total : picked + 1
  const look = useMemo(() => houseAt(house, step), [house, step])

  const walk = () => {
    setPicked(null)
    setSelectedId(null)
    setWalking(!walking)
  }
  const pick = (i) => {
    setWalking(false)
    setSelectedId(null)
    setPicked(i === picked ? null : i)
  }
  const wholeHouse = (id = view.id) => {
    setWalking(false)
    setPicked(null)
    setView((v) => ({ id, n: v.n + 1 }))
  }
  const select = (id) => setSelectedId(id === selectedId ? null : id)

  // Escape: back to the whole house.
  useEffect(() => {
    if (!walking && picked === null && !selectedId) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setWalking(false)
      setPicked(null)
      setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [walking, picked, selectedId])

  // The move the history points at: the one picked, or how the clicked part
  // got its material (-1: nobody gave it one).
  const current = picked ?? (selectedId ? moves.findLastIndex((m) => m.surfaceId === selectedId) : null)

  return (
    <main className="visit" data-walking={walking}>
      <div className="visit__stage">
        <HouseScene
          {...look}
          house={house}
          step={step}
          view={view}
          selectedId={selectedId}
          onSelect={select}
          walking={walking}
          spot={picked === null ? null : moves[picked].surfaceId}
          onWalked={() => setWalking(false)}
          onRoom={setRoom}
        />
        <a className="chip visit__back" href="#/street">
          ← The street
        </a>
        <p className="visit__room" data-shown={walking && !!room} aria-hidden="true">
          {room}
        </p>
        <button type="button" className="walk" onClick={walk} aria-pressed={walking}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={walking ? 'M6 6h12v12H6z' : 'M7 4.5v15l12-7.5z'} />
          </svg>
          {walking ? 'Stop' : 'Walk through'}
        </button>
        <FloorButtons current={picked === null && !walking ? view.id : null} onChange={wholeHouse} />
      </div>

      <aside className="panel">
        <header className="panel__head">
          <nav className="panel__others" aria-label="Other houses">
            {previous ? (
              <a className="chip" href={`#/${previous.number}`} aria-label={`House ${previous.shown}`}>
                ← {previous.shown}
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a className="chip" href={`#/${next.number}`} aria-label={`House ${next.shown}`}>
                {next.shown} →
              </a>
            )}
          </nav>
          <h1>House {house.shown}</h1>
          <p className="panel__date">
            {dateOf(house.startedAt)}, {timeOf(house.startedAt)}
          </p>
          <dl className="panel__stats">
            <div>
              <dt>{total === 1 ? 'Material' : 'Materials'}</dt>
              <dd>{total}</dd>
            </div>
            {lengthOf(house) && (
              <div>
                <dt>Building</dt>
                <dd>{lengthOf(house)}</dd>
              </div>
            )}
            <div>
              <dt>The house</dt>
              <dd>{house.finished ? 'Finished' : 'Unfinished'}</dd>
            </div>
          </dl>
        </header>

        <History
          moves={moves}
          current={current}
          picked={picked}
          selectedId={selectedId}
          onPick={pick}
          onLeave={() => {
            setSelectedId(null)
            wholeHouse()
          }}
        />
      </aside>
    </main>
  )
}

// Every material placed, first to last. Picking one goes to it, and tells who
// chose it; picking it again (or the whole house) goes back.
function History({ moves, current, picked, selectedId, onPick, onLeave }) {
  const list = useRef()
  useEffect(() => {
    if (current !== null && current >= 0) list.current?.children[current]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [current])
  return (
    <section className="history" aria-labelledby="history-title">
      <div className="history__head">
        <h2 id="history-title">History</h2>
        {picked !== null || selectedId ? (
          <button type="button" className="history__leave" onClick={onLeave}>
            The whole house
          </button>
        ) : (
          <span className="history__hint">Pick one to go and see it</span>
        )}
      </div>
      {current === -1 && (
        <p className="history__note">
          <strong>{placeOf({ surfaceId: selectedId })}</strong> Not filled in yet
        </p>
      )}
      <ol ref={list}>
        {moves.map((move, i) => {
          const material = MATERIALS_BY_ID[move.materialId]
          const here = i === current
          return (
            <li key={i}>
              <button type="button" className="history__item" aria-current={here ? 'step' : undefined} onClick={() => onPick(i)}>
                <span className="history__number">{i + 1}</span>
                <span className="history__swatch" style={swatchStyle(material)} />
                <span className="history__text">
                  <span className="history__what">{material.label}</span>
                  <span className="history__where">{placeOf(move)}</span>
                  {here && <span className="history__who">{whoOf(move)}</span>}
                </span>
                {move.at && <time className="history__when">{timeOf(new Date(move.at))}</time>}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// How long it took to build: "1 h 05", "48 min". Unknown: null.
function lengthOf(house) {
  const last = house.moves.at(-1)?.at
  if (!last) return null
  const minutes = Math.round((new Date(last) - house.startedAt) / 60000)
  if (minutes < 1) return null
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}
