// The front page: the newest house in 3D, and every house as a row with its
// materials in the order they were placed. No two houses have the same strip.

import { useMemo } from 'react'
import { dateOf, houseAt, timeOf } from '../data/houses'
import { HouseScene } from '../scene/HouseScene'
import { Strip } from './Strip'

export function HouseList({ houses }) {
  const newest = houses[0]
  const look = useMemo(() => houseAt(newest, newest.moves.length), [newest])
  return (
    <main className="home">
      <a className="home__stage" href={`#/${newest.number}`} aria-label={`Visit house ${newest.number}`}>
        <HouseScene {...look} turning />
      </a>
      <div className="home__list">
        <header>
          <p className="eyebrow">agora. at ARCHITECT@WORK</p>
          <h1>The houses you built together</h1>
        </header>
        <ol className="houses">
          {houses.map((house) => (
            <li key={house.number}>
              <a href={`#/${house.number}`}>
                <span className="houses__name">House {house.number}</span>
                <span className="houses__meta">
                  {dateOf(house.startedAt)}, {timeOf(house.startedAt)}
                </span>
                <Strip moves={house.moves} />
              </a>
            </li>
          ))}
        </ol>
      </div>
    </main>
  )
}
