// The material catalogue: plain rows, one per material (columns in README.md).
// They come from Supabase; without it, from the fallback in the code.
//
// main.jsx calls loadCatalogue() before it imports the app, so everything that
// reads ROWS (config/materials.js) already has the right ones.

import { CATEGORIES_BY_ID } from '../config/categories'
import { FAMILIES } from '../textures/families'
import { FALLBACK } from './fallback'

const TIMEOUT_MS = 5000 // longer than this: start with the fallback

export let ROWS = FALLBACK

// `fetchRows(signal)` gets the rows of the Supabase table. Never throws.
export async function loadCatalogue(fetchRows) {
  try {
    ROWS = withFallback(await inTime(fetchRows))
  } catch (error) {
    console.warn(`[materials] using the fallback: ${error.message}`)
  }
}

async function inTime(fetchRows) {
  const abort = new AbortController()
  let timer
  const tooSlow = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Supabase took too long'))
      abort.abort()
    }, TIMEOUT_MS)
  })
  try {
    return await Promise.race([fetchRows(abort.signal), tooSlow])
  } finally {
    clearTimeout(timer)
  }
}

// The usable rows from Supabase. A material that's only in the fallback (deleted
// from Supabase) comes along hidden: saved houses may still have it.
function withFallback(rows) {
  if (!Array.isArray(rows)) throw new Error('no rows')
  const good = rows.filter((row) => {
    const problem = problemWith(row)
    if (problem) console.warn(`[materials] skipped "${row?.id}": ${problem}`)
    return !problem
  })
  if (!good.some((row) => !row.hidden)) throw new Error('no visible materials in Supabase')
  const ids = new Set(good.map((row) => row.id))
  return [...good, ...FALLBACK.filter((row) => !ids.has(row.id)).map((row) => ({ ...row, hidden: true }))]
}

// Why a row can't be used, or null. One mistake never stops the game.
function problemWith(row) {
  if (!row?.id || !row.name) return 'no id or name'
  if (!CATEGORIES_BY_ID[row.category]) return `unknown category "${row.category}"`
  if (row.second_category && !CATEGORIES_BY_ID[row.second_category]) return `unknown category "${row.second_category}"`
  if (!FAMILIES[row.family]) return `unknown family "${row.family}"`
  if (!/^#[0-9a-f]{6}$/i.test(row.color)) return `"${row.color}" is not a colour like #b8946c`
  return null
}
