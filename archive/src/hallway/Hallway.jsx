import { useCallback, useState } from 'react'
import { dateOf, timeOf } from '../data/houses'
import { OUTSIDE_ID } from '../house/config/room'
import { FloorButtons } from '../house/ui/FloorButtons'
import { useIdle } from '../useIdle'
import fxLines from '../assets/hallway/fx-lines.svg'
import fxDots from '../assets/hallway/fx-dots.svg'
import glow from '../assets/hallway/glow.svg'
import effects from '../assets/hallway/effects.svg'
import { Glitch } from './Glitch'
import { HallwayHouse } from './HallwayHouse'

const IDLE_MS = 20000
const SITE_IDLE_MS = 30000
const FORCED = new URLSearchParams(location.search).has('tour')
const PHONE = matchMedia('(max-width: 700px), (pointer: coarse)').matches
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches && !FORCED

export function Hallway({ houses, site = false }) {
  const count = houses.length
  const [index, setIndex] = useState(count - 1)
  const [driving, setDriving] = useState(false)
  const [title, setTitle] = useState(true)
  const [floor, setFloor] = useState(OUTSIDE_ID)
  const [intro, setIntro] = useState(true)
  const idle = useIdle(FORCED ? 1000 : site ? SITE_IDLE_MS : IDLE_MS)
  const auto = site ? idle : FORCED || !PHONE || !driving || idle
  if (site && idle && floor !== OUTSIDE_ID) setFloor(OUTSIDE_ID)
  const house = houses[Math.min(index, count - 1)]

  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count])
  const step = (direction) => {
    setDriving(true)
    setIndex((i) => (i + direction + count) % count)
  }

  return (
    <main className="hallway" data-site={site} data-title={site ? false : title} data-auto={auto}>
      <div className="hallway__backdrop" aria-hidden="true">
        <i className="hallway__vignette" />
        <i className="hallway__band" />
        <img className="hallway__fx" src={fxLines} alt="" />
        <img className="hallway__fx" src={fxDots} alt="" />
        <img className="hallway__glow" src={glow} alt="" />
        <div className="hallway__effects" style={{ backgroundImage: `url("${effects}")` }} />
        <Glitch />
      </div>

      <div className="hallway__stage">
        <HallwayHouse house={house} count={count} auto={auto} still={STILL} site={site} floor={floor} onNext={next} onTitle={setTitle} />
      </div>

      <p className="hallway__logo" aria-hidden="true">
        <svg className="pop" viewBox="0 0 200 72" preserveAspectRatio="none">
          <path className="pop__ring" d="M-7 9.1 L9.1 -7 H207 V62.9 L190.9 79 H-7 Z" />
          <path className="pop__frame" d="M0 12 L12 0 H200 V60 L188 72 H0 Z" />
        </svg>
        <span className="hallway__word">
          agora<span>.</span>
        </span>
      </p>
      {!site && (
        <header className="hallway__head">
          <h1>Take back your design time</h1>
          <p>Visitors in the two halls build each house together.</p>
        </header>
      )}
      {site && <FloorButtons current={auto ? null : floor} onChange={setFloor} />}
      {site && (
        <aside className="hallway__intro" data-shown={intro && !auto} onClick={() => setIntro(false)}>
          <svg className="pop" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true">
            <path className="pop__ring" d="M-6 18.7 L18.7 -6 H306 V131.3 L281.3 156 H-6 Z" />
            <path className="pop__frame" d="M0 20 L20 0 H300 V130 L280 150 H0 Z" />
          </svg>
          <h2>The agora archive</h2>
          <p>Every finished house from our game agora is kept here, built together by visitors at ARCHITECT@WORK. Find your own house or browse the others: drag to look around, zoom in and step inside.</p>
          <button type="button" aria-label="Close" onClick={() => setIntro(false)}>
            Got it
          </button>
        </aside>
      )}

      <nav className="hallway__controls" aria-label="Houses">
        <button type="button" className="hallway__step" aria-label="Previous house" onClick={() => step(-1)}>
          <Arrow back />
        </button>
        <p className="hallway__label" aria-live="polite">
          {site && (
            <svg className="pop" viewBox="0 0 220 72" preserveAspectRatio="none" aria-hidden="true">
              <path className="pop__ring" d="M-6 12.7 L12.7 -6 H226 V59.3 L207.3 78 H-6 Z" />
              <path className="pop__frame" d="M0 14 L14 0 H220 V58 L206 72 H0 Z" />
            </svg>
          )}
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
