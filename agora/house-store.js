// Saves the houses in Supabase, for the archive website (../archive). A Vite
// plugin like relay.js, so it runs inside the dev server:
//
//   POST /api/house     { id, version, moves, finished }
//   DELETE /api/houses  every house, for good (the launcher's button; this Mac only)
//
// The secret key stays here, on the server: browsers can only read houses.
// Every house is first written to houses/<id>.json, then sent. When that fails
// (no internet at the event) it's tried again, also after a restart.
// Without keys (.env.local) nothing is saved.

import { Buffer } from 'node:buffer'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { lanAddresses } from './relay.js'

const RETRY_MS = 15000
const TIMEOUT_MS = 10000
const MAX_BODY = 1_000_000 // bytes; a whole house is some tens of kB
const DIR = fileURLToPath(new URL('./houses/', import.meta.url))
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export function houseStore({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: key }) {
  let store = null
  const attach = (server) => {
    if (url && key) store ??= createStore(url, key)
    else log('no Supabase keys in .env.local: houses are not saved')

    server.middlewares.use('/api/house', async (req, res) => {
      const reply = (status) => res.writeHead(status).end()
      if (req.method !== 'POST') return reply(405)
      // JSON only: a page on another site can't send that here unasked
      if (!req.headers['content-type']?.startsWith('application/json')) return reply(415)
      try {
        const house = parseHouse(await readBody(req))
        store?.save(house)
        reply(204)
      } catch (error) {
        log(`refused a house: ${error.message}`)
        reply(400)
      }
    })

    server.middlewares.use('/api/houses', async (req, res) => {
      const reply = (status) => res.writeHead(status).end()
      if (req.method !== 'DELETE') return reply(405)
      if (!isThisMac(req)) return reply(403) // not for everyone on the Wi-Fi
      if (!store) return reply(503)
      try {
        await store.clear()
        log('all houses deleted')
        reply(204)
      } catch (error) {
        log(`houses not deleted: ${error.message}`)
        reply(502)
      }
    })
  }
  return { name: 'house-store', configureServer: attach, configurePreviewServer: attach }
}

export function isThisMac(req) {
  const address = req.socket.remoteAddress?.replace(/^::ffff:/, '')
  return address === '::1' || address?.startsWith('127.') || lanAddresses().includes(address)
}

function createStore(url, key) {
  const supabase = createClient(url, key, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }) },
  })
  const latest = new Map() // id → { house, sent: the version Supabase has }
  let flushing = false
  let queue = Promise.resolve() // talking to Supabase, one thing at a time
  const inTurn = (task) => (queue = queue.then(task, task))

  const write = ({ house, sent }) => writeFileSync(`${DIR}${house.id}.json`, JSON.stringify({ house, sent }))

  // Houses that weren't sent yet when the server stopped.
  mkdirSync(DIR, { recursive: true })
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.json'))) {
    try {
      const entry = JSON.parse(readFileSync(DIR + file, 'utf8'))
      latest.set(entry.house.id, entry)
    } catch {
      log(`can't read houses/${file}, skipped`)
    }
  }

  // One at a time, so two windows sending the same new house can't add it twice.
  function flush() {
    if (flushing) return
    flushing = true
    inTurn(sendAll)
  }
  async function sendAll() {
    try {
      let entry
      while ((entry = [...latest.values()].find((e) => e.sent < e.house.version))) {
        const house = entry.house
        await send(supabase, house)
        entry.sent = house.version
        write(entry)
      }
    } catch (error) {
      log(`not sent, trying again: ${error.message}`)
    } finally {
      flushing = false
    }
  }
  flush()
  setInterval(flush, RETRY_MS).unref()

  return {
    save(house) {
      const entry = latest.get(house.id)
      if (entry && entry.house.version >= house.version) return
      const next = entry ?? { sent: -1 }
      next.house = house
      latest.set(house.id, next)
      write(next)
      flush()
    },
    // Supabase first: if that fails, the copies here are kept too.
    clear: () =>
      inTurn(async () => {
        const { error } = await supabase.rpc('clear_houses')
        if (error) throw error
        for (const id of latest.keys()) rmSync(`${DIR}${id}.json`, { force: true })
        latest.clear()
      }),
  }
}

// Add or update, not an upsert: an upsert uses up a house number every time.
async function send(supabase, { id, version, moves, finished }) {
  const houses = () => supabase.from('houses')
  const { data: saved, error } = await houses().select('version').eq('id', id).maybeSingle()
  if (error) throw error
  if (saved && saved.version >= version) return
  const row = { version, moves, finished, updated_at: new Date().toISOString() }
  const result = saved
    ? await houses().update(row).eq('id', id)
    : await houses().insert({ id, started_at: moves[0].at ?? row.updated_at, ...row })
  if (result.error) throw result.error
}

function parseHouse(text) {
  const { id, version, moves, finished } = JSON.parse(text)
  if (!UUID.test(id) || !Number.isInteger(version) || !Array.isArray(moves) || !moves.length) throw new Error('not a house')
  return { id, version, moves, finished: !!finished }
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new Error('too big')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const log = (msg) => console.log(`[houses] ${msg}`)
