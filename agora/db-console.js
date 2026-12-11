// The database console (src/ui/DbConsole.jsx: type "dev" on the launcher).
// A Vite plugin like house-store.js, so the secret key stays here, on the
// server. Only this Mac may use it, and only on the tables and columns below:
//
//   GET    /api/db           { ready }: are there keys in .env.local
//   GET    /api/db/<table>   every row
//   POST   /api/db/<table>   [rows]                add them        → the rows as saved
//   PATCH  /api/db/<table>   { keys, changes }     change them all → the rows as saved
//   DELETE /api/db/<table>   { keys }              delete them     → the rows they were
//
// One row or many, the same way: hiding twenty materials is one request.
// What Supabase refuses comes back as { error } in a plain sentence.

import { Buffer } from 'node:buffer'
import { createClient } from '@supabase/supabase-js'
import { isThisMac } from './house-store.js'

const TIMEOUT_MS = 10000
const MAX_BODY = 2_000_000 // bytes

// `edit`: the columns the console may change. `add`: the columns a new row
// may have (none: rows of this table are only made by the game).
const MATERIAL_COLUMNS = ['name', 'hidden', 'category', 'second_category', 'family', 'color', 'tile', 'roughness', 'metalness', 'clearcoat', 'bump', 'through', 'params']
const TABLES = {
  // The id never changes: saved houses use it.
  materials: { key: 'id', order: 'id', edit: MATERIAL_COLUMNS, add: ['id', ...MATERIAL_COLUMNS] },
  houses: { key: 'id', order: 'number', edit: ['finished', 'hidden', 'moves'], add: [] },
}

export function dbConsole({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: key }) {
  const supabase = url && key
    ? createClient(url, key, {
        auth: { persistSession: false },
        global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }) },
      })
    : null

  const attach = (server) => {
    server.middlewares.use('/api/db', async (req, res) => {
      const send = (status, body) =>
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body ?? {}))
      if (!isThisMac(req)) return send(403, { error: 'Only the Mac that runs the dev server can open the database.' })

      const [name, extra] = new URL(req.url, 'http://x').pathname.split('/').filter(Boolean)
      if (!name) return send(200, { ready: !!supabase })
      if (!supabase) return send(503, { error: 'There are no Supabase keys in agora/.env.local.' })
      const table = TABLES[name]
      if (!table || extra) return send(404, { error: `There is no table "${name}" here.` })
      // JSON only: a page on another site can't send that here unasked.
      const writing = req.method !== 'GET'
      if (writing && !req.headers['content-type']?.startsWith('application/json')) return send(415)

      try {
        const rows = () => supabase.from(name)
        const body = writing ? await readJson(req) : null
        const keys = Array.isArray(body?.keys) ? body.keys.filter((k) => typeof k === 'string') : []
        if ((req.method === 'PATCH' || req.method === 'DELETE') && !keys.length) return send(400, { error: 'No rows chosen.' })
        let result
        if (req.method === 'GET') result = await rows().select().order(table.order)
        else if (req.method === 'POST') {
          if (!table.add.length) return send(405, { error: `New ${name} are only made by the game.` })
          if (!Array.isArray(body) || !body.length) return send(400, { error: 'Nothing to add.' })
          result = await rows().insert(body.map((row) => pick(row, table.add))).select()
        } else if (req.method === 'PATCH') {
          const changes = pick(body.changes, table.edit)
          if (!Object.keys(changes).length) return send(400, { error: 'Nothing to change.' })
          result = await rows().update(changes).in(table.key, keys).select()
        } else if (req.method === 'DELETE') result = await rows().delete().in(table.key, keys).select()
        else return send(405)

        if (result.error) return send(400, { error: plain(result.error) })
        if (writing) log(`${req.method.toLowerCase()} ${name}: ${result.data.map((row) => row[table.key]).join(', ')}`)
        send(200, result.data)
      } catch (error) {
        send(502, { error: error.name === 'TimeoutError' ? 'Supabase took too long. Is this Mac online?' : error.message })
      }
    })
  }
  return { name: 'db-console', configureServer: attach, configurePreviewServer: attach }
}

const pick = (body, columns) => Object.fromEntries(Object.entries(body ?? {}).filter(([column]) => columns.includes(column)))

// Postgres's errors, said plainly.
function plain(error) {
  const message = error.message ?? String(error)
  const column = message.match(/column "(\w+)"/)?.[1]
  const check = message.match(/constraint "\w+?_(\w+?)_check"/)?.[1]
  if (error.code === '23505') return 'There is already a row with this id.'
  if (error.code === '23502') return `${column ?? 'A column'} can’t be empty.`
  if (error.code === '23514') return check ? `That value isn’t allowed for ${check}.` : 'Two values don’t go together (a second category the same as the first?).'
  if (error.code === '22P02') return message.replace(/^invalid input value for enum (?:public\.)?material_(\w+): /, 'Unknown $1: ')
  if (error.code === 'PGRST116') return 'That row isn’t there any more. Refresh the list.'
  return message
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new Error('That is too big to send.')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const log = (msg) => console.log(`[db] ${msg}`)
