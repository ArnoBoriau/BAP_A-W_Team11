import { AREAS_BY_ID, OUTSIDE_ID } from '../config/room'

const AREAS = Object.values(AREAS_BY_ID)
const NEAR = 2.5

const gap = (a, x, z) => Math.hypot(Math.max(a.x[0] - x, 0, x - a.x[1]), Math.max(a.z[0] - z, 0, z - a.z[1]))

export function revealRoom(surface) {
  if (!surface) return undefined
  if (surface.roomId !== OUTSIDE_ID || !surface.box || surface.kind === 'floor') return surface.roomId
  if (surface.level !== 'ground' && surface.level !== 'upper') return surface.roomId
  const cx = (surface.box.min[0] + surface.box.max[0]) / 2
  const cz = (surface.box.min[2] + surface.box.max[2]) / 2
  const alongX = surface.side === 'East' || surface.side === 'West'
  const points = surface.facade
    ? [[alongX ? cx + 1.2 : cx, alongX ? cz : cz + 1.2], [alongX ? cx - 1.2 : cx, alongX ? cz : cz - 1.2]]
    : [[cx, cz]]
  const rooms = AREAS.filter((a) => a.id !== OUTSIDE_ID && a.level === surface.level)
  let best = null
  let bestGap = NEAR
  for (const [x, z] of points) {
    for (const a of rooms) {
      const d = gap(a, x, z)
      if (d < bestGap) {
        best = a
        bestGap = d
      }
    }
  }
  return best ? best.id : surface.roomId
}
