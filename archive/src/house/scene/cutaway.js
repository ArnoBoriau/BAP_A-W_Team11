export const cutaway = { spread: 0, latch: false, pace: 1 }
export const DECK = 3.5

export function delayOf(level, walls, down, order, hidden) {
  const s = cutaway.spread * cutaway.pace
  // the roof goes first and comes back last: after the last wall of the upper floor has started to rise
  if (level === 'roof') return down ? 0 : s ? 1.9 * s + 0.6 : 0
  if (level === 'upper') {
    if (walls) return down ? (hidden ? 0.1 * s + 0.3 * s * order : 0.4 * s + s * order) : 0.9 * s + s * order
    return down ? 0.2 * s : 0.6 * s
  }
  return down ? 0.5 * s + s * order : s * order
}
