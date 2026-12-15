import { SURFACES_BY_ID } from '../config/room'
import { blanks } from '../state/game'

const FACING = { South: 0.91, East: 0.41 }
const PREFERRED = { ground: 'Facade_South_Ground_3', upper: 'Facade_South_Upper_2' }

const reach = ({ box: { min, max } }) => Math.max(max[0] - min[0], max[2] - min[2])
const score = (surface) => reach(surface) * FACING[surface.side]

export function hudTargets(game) {
  const open = blanks(game).filter((s) => s.facade && FACING[s.side])
  const best = (level) =>
    open.find((s) => s.id === PREFERRED[level]) ?? open.filter((s) => s.level === level).sort((a, b) => score(b) - score(a))[0] ?? null
  return { facade: best('ground'), upstairs: best('upper'), visited: SURFACES_BY_ID.Facade_South_Ground_5 ?? null, openFacades: blanks(game).filter((s) => s.facade).length }
}
