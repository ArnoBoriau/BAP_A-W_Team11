import { useCallback, useState } from 'react'
import { dateOf, timeOf } from '../data/houses'
import { useIdle } from '../useIdle'
import { Drift } from '../ui/Drift'
import fxLines from '../assets/hallway/fx-lines.svg'
import fxDots from '../assets/hallway/fx-dots.svg'
import glow from '../assets/hallway/glow.svg'
import { HallwayHouse } from './HallwayHouse'

const IDLE_MS = 20000
const FORCED = new URLSearchParams(location.search).has('tour')
const PHONE = matchMedia('(max-width: 700px), (pointer: coarse)').matches
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches && !FORCED

export function Hallway({ houses }) {
  const count = houses.length
  const [index, setIndex] = useState(count - 1)
  const [driving, setDriving] = useState(false)
  const idle = useIdle(FORCED ? 1000 : IDLE_MS)
  const auto = FORCED || !PHONE || !driving || idle
  const house = houses[Math.min(index, count - 1)]

  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count])
  const step = (direction) => {
    setDriving(true)
    setIndex((i) => (i + direction + count) % count)
  }

  return (
    <main className="hallway">
      <div className="hallway__backdrop" aria-hidden="true">
        <i className="hallway__vignette" />
        <i className="hallway__band" />
        <img className="hallway__fx" src={fxLines} alt="" />
        <img className="hallway__fx" src={fxDots} alt="" />
        <img className="hallway__glow" src={glow} alt="" />
        <Drift />
      </div>

      <div className="hallway__stage">
        <HallwayHouse house={house} count={count} auto={auto} still={STILL} onNext={next} />
      </div>

      <p className="hallway__logo" aria-hidden="true">
        agora<span>.</span>
      </p>
      <header className="hallway__head">
        <h1>Take back your design time</h1>
        <p>Visitors in the two halls build each house together.</p>
      </header>

      <nav className="hallway__controls" aria-label="Houses">
        <button type="button" className="hallway__step" aria-label="Previous house" onClick={() => step(-1)}>
          <Arrow back />
        </button>
        <p className="hallway__label" aria-live="polite">
          <strong>House {house.shown}</strong>
          <span>
            {dateOf(house.startedAt)} · {timeOf(house.startedAt)}
          </span>
        </p>
        <button type="button" className="hallway__step" aria-label="Next house" onClick={() => step(1)}>
          <Arrow />
        </button>
      </nav>
    </main>
  )
}

function Arrow({ back }) {
  return (
    <svg viewBox="0 0 30 24" aria-hidden="true" style={back ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M1.5 12H27.5M16.5 22L27.5 12L16.5 2" />
    </svg>
  )
}
