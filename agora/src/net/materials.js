// The materials from Supabase, by way of the dev server (material-store.js), so
// both MacBooks get the same list. data/catalogue.js falls back when this fails.

import { ROWS } from '../data/catalogue'

export async function fetchMaterials(signal) {
  const response = await fetch('/api/materials', { signal })
  if (!response.ok) throw new Error(`the dev server answered ${response.status}`)
  return response.json()
}

// Does this window know every material in a game that came from another
// window? If not, one was added in Supabase after this window opened: reload to
// get it. Only once per material, so one that's really gone can't keep reloading.
export function knowsMaterials({ config, glazing, materialIds, lastMove }) {
  const known = new Set(ROWS.map((row) => row.id))
  const used = [...Object.values(config), ...Object.values(glazing), ...materialIds, lastMove?.materialId]
  const missing = used.find((id) => id && !known.has(id))
  if (!missing) return true
  const key = `materials:reloaded-for:${missing}`
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1')
    location.reload()
  }
  return false
}
