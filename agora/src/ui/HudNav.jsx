import frame from '../assets/hud/nav/frame.svg'
import bg from '../assets/hud/nav/bg.svg'
import hatch from '../assets/hud/nav/hatch.svg'

const TABS = ['Lobby', 'Materials', 'Design']

export function HudNav({ current }) {
  return (
    <nav className="hud-nav" aria-label="Progress">
      <img className="hud-nav__frame" src={frame} alt="" />
      <img className="hud-nav__bg" src={bg} alt="" />
      {TABS.map((tab) => (
        <span key={tab} className="hud-nav__tab" data-current={tab === current ? 'true' : undefined} aria-current={tab === current ? 'step' : undefined}>
          {tab === current && <img className="hud-nav__hatch" src={hatch} alt="" />}
          {tab}
        </span>
      ))}
    </nav>
  )
}
