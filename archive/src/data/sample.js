// Made-up houses, as rows of the houses table, to work on the archive without
// Supabase keys (npm run dev only). The same ones every time.

import { SURFACES } from '../house/config/room'
import { MATERIALS } from '../house/config/materials'
import { seededRandom } from '../house/textures/draw'

const SIZES = [1, 0.35, 0.7, 0.15, 0.5] // how much of the house is filled in

export function sampleRows() {
  return SIZES.map((size, i) => {
    const random = seededRandom(i + 1)
    const pick = (list) => list[Math.floor(random() * list.length)]
    const palette = Array.from({ length: 12 }, () => pick(MATERIALS))
    const start = Date.UTC(2026, 10, 24, 9 + i)
    const at = (n) => new Date(start + n * 25000).toISOString()
    const surfaces = SURFACES.map((s) => [random(), s])
      .sort((a, b) => a[0] - b[0])
      .slice(0, Math.max(1, Math.round(SURFACES.length * size)))
    const moves = surfaces.map(([, surface], n) => ({
      round: n + 1,
      giver: n % 2 ? 'B' : 'A',
      placer: n % 2 ? 'A' : 'B',
      materialId: pick(palette).id,
      surfaceId: surface.id,
      at: at(n),
      computer: i === 1 ? 'B' : null,
    }))
    return { number: i + 1, moves, finished: size === 1, started_at: at(0), updated_at: at(moves.length) }
  }).reverse()
}
