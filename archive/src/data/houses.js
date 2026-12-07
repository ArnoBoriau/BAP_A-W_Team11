// The houses, from Supabase (supabase/schema.sql), and what the pages need to
// know about one:
//   { number, finished, startedAt, updatedAt, moves: [move] }
// A house is its moves; what it looks like after some of them is houseAt().

import { createClient } from '@supabase/supabase-js'
import { AREAS_BY_ID, DEFAULT_ROOM_CONFIG, SURFACES_BY_ID } from '../house/config/room'
import { MATERIALS_BY_ID } from '../house/config/materials'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

let supabase = null
const houses = () => {
  supabase ??= createClient(URL, KEY)
  return supabase.from('houses').select('number, moves, finished, started_at, updated_at').order('number')
}

// Every house, oldest first: their order on the street.
export async function loadHouses() {
  if (URL && KEY) {
    const { data, error } = await houses()
    if (error) throw error
    return toHouses(data)
  }
  // No keys yet: made-up houses to work with, never on the real site.
  if (import.meta.env.DEV) {
    const { sampleRows } = await import('./sample')
    return toHouses(sampleRows()).sort((a, b) => a.number - b.number)
  }
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are not set')
}

// The same houses with what was built since: new ones at the end, and the ones
// still being built. Only asks for what changed. Nothing did: the same list.
export async function refreshHouses(known) {
  if (!URL || !KEY) return known
  const since = new Date(Math.max(0, ...known.map((h) => h.updatedAt.getTime())))
  const { data, error } = await houses().gt('updated_at', since.toISOString())
  if (error) throw error
  const changed = toHouses(data)
  if (!changed.length) return known
  const byNumber = new Map([...known, ...changed].map((h) => [h.number, h]))
  return [...byNumber.values()].sort((a, b) => a.number - b.number)
}

const toHouses = (rows) => rows.map(fromRow).filter((house) => house.moves.length)

const fromRow = (row) => ({
  number: row.number,
  finished: row.finished,
  startedAt: new Date(row.started_at),
  updatedAt: new Date(row.updated_at),
  // a part or material that agora no longer has can't be drawn
  moves: row.moves.filter((m) => SURFACES_BY_ID[m.surfaceId] && MATERIALS_BY_ID[m.materialId]),
})

// What the house looks like after its first `step` moves, the same way the
// game does it (agora state/game.js applyPlacement): { config, glazing }.
export function houseAt(house, step) {
  const config = { ...DEFAULT_ROOM_CONFIG }
  const glazing = {}
  for (const { surfaceId, materialId } of house.moves.slice(0, step)) {
    delete glazing[surfaceId]
    if (MATERIALS_BY_ID[materialId].through) glazing[surfaceId] = materialId
    else config[surfaceId] = materialId
  }
  return { config, glazing }
}

export const colorOf = (move) => MATERIALS_BY_ID[move.materialId].row.color

// "Kitchen, north wall" / "Kitchen floor" / "Roof"
export function placeOf(move) {
  const { label, roomId } = SURFACES_BY_ID[move.surfaceId]
  const room = AREAS_BY_ID[roomId].label
  if (roomId === 'outside' || label.toLowerCase().startsWith(room.toLowerCase())) return label
  return `${room}, ${label.toLowerCase()}`
}

// "Hall A chose, Hall B placed"
export function whoOf(move) {
  const name = (hall) => (move.computer === hall ? 'the computer' : `Hall ${hall}`)
  const text = `${name(move.giver)} chose, ${name(move.placer)} placed`
  return text[0].toUpperCase() + text.slice(1)
}

export const dateOf = (date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
export const timeOf = (date) => date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
