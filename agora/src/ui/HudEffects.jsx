import effects from '../assets/hud/waiting/effects.svg'
import axes from '../assets/hud/axes.svg'

export function HudEffects({ bare = false }) {
  return (
    <div className="fx" aria-hidden="true">
      <div className="fx__glow" />
      <div className="fx__lines" style={{ backgroundImage: `url("${effects}")` }} />
      {!bare && <img className="fx__axes" src={axes} alt="" />}
      {!bare && <p className="fx__readout">X 053.8 • Y 116.5 • Z 004.1</p>}
    </div>
  )
}
