// Copies materials between Supabase and the fallback in the code.
//
//   npm run materials:push   code → Supabase: adds the ones Supabase doesn't have
//                            yet. Never changes one that's already there.
//   npm run materials:pull   Supabase → code: makes the fallback the same as Supabase

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const DIR = fileURLToPath(new URL('../src/data/fallback/', import.meta.url))
const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env

const stop = (message) => {
  console.error(message)
  process.exit(1)
}
if (!url || !key) stop('Fill in SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.')

const table = () => createClient(url, key, { auth: { persistSession: false } }).from('materials')
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'))
const read = (file) => JSON.parse(readFileSync(DIR + file, 'utf8'))

async function push() {
  const rows = files.flatMap(read)
  // defaultToNull: false → a column a row leaves out gets the table's default
  const { data, error } = await table().upsert(rows, { onConflict: 'id', ignoreDuplicates: true, defaultToNull: false }).select('id')
  if (error) stop(`Not pushed: ${error.message}\nDid you run archive/supabase/materials.sql in Supabase?`)
  console.log(`${data.length} added to Supabase, ${rows.length - data.length} were already there.`)
}

async function pull() {
  const { data, error } = await table().select().order('id')
  if (error) stop(`Not pulled: ${error.message}`)
  if (!data.length) stop('Not pulled: the table in Supabase is empty.')
  const extra = data.find((row) => !files.includes(`${row.category}.json`))
  if (extra) stop(`Not pulled: there's no fallback file for the category "${extra.category}" yet (src/data/fallback.js).`)
  for (const file of files) {
    // the rows already in the file keep their place, new ones go at the end
    const place = new Map(read(file).map((row, i) => [row.id, i]))
    const rank = (row) => place.get(row.id) ?? Infinity
    const rows = data.filter((row) => `${row.category}.json` === file).sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))
    writeFileSync(DIR + file, JSON.stringify(rows.map(tidy), null, 2) + '\n')
  }
  console.log(`${data.length} materials copied into src/data/fallback.`)
}

// Only what's filled in, in the order of the README.
const tidy = ({ id, name, category, second_category, hidden, family, color, through, tile, roughness, metalness, clearcoat, bump, params }) => ({
  id,
  name,
  category,
  ...(second_category && { second_category }),
  ...(hidden && { hidden }),
  family,
  color,
  ...(through && { through }),
  tile,
  roughness,
  metalness,
  clearcoat,
  bump,
  params,
})

const run = { push, pull }[process.argv[2]]
if (!run) stop('Use: npm run materials:push, or npm run materials:pull')
await run()
