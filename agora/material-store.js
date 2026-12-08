// The materials from Supabase, for the game. A Vite plugin like house-store.js,
// so it runs inside the dev server and the secret key stays here:
//
//   GET /api/materials   the rows of the materials table, read again each time
//
// No internet: the last rows it read. None yet, or no keys (.env.local): 503,
// and the game uses its fallback (src/data/catalogue.js).

import { createClient } from '@supabase/supabase-js'

const TIMEOUT_MS = 3000 // less than the game waits (src/data/catalogue.js)

export function materialStore({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: key }) {
  const supabase = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null
  let latest = null

  const read = async () => {
    const { data, error } = await supabase
      .from('materials')
      .select()
      .order('id') // always the same order: both windows deal the same offer
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error) throw error
    latest = data
  }

  const attach = (server) => {
    if (!supabase) log('no Supabase keys in .env.local: using the fallback materials')
    server.middlewares.use('/api/materials', async (req, res) => {
      if (req.method !== 'GET') return res.writeHead(405).end()
      try {
        if (supabase) await read()
      } catch (error) {
        log(`can't read them, ${latest ? 'using the last ones' : 'using the fallback'}: ${error.message}`)
      }
      if (!latest) return res.writeHead(503).end()
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(latest))
    })
  }
  return { name: 'material-store', configureServer: attach, configurePreviewServer: attach }
}

const log = (msg) => console.log(`[materials] ${msg}`)
