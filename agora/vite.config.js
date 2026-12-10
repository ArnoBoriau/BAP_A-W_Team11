import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig, loadEnv } from 'vite'
import { relay, lanAddresses } from './relay.js'
import { houseStore } from './house-store.js'
import { materialStore } from './material-store.js'
import { dbConsole } from './db-console.js'

// `npm run dev`      → this Mac only (both windows side by side, http://localhost)
// `npm run dev:lan`  → also reachable from another MacBook on the same Wi-Fi.
//                      Served over https (self-signed): browsers only allow the
//                      camera on https or localhost.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'SUPABASE_')
  return {
    plugins: [react(), relay(), houseStore(env), materialStore(env), dbConsole(env), mode === 'lan' && basicSsl()],
    server: mode === 'lan' ? { host: true } : {},
    define: {
      __LAN_ADDRESSES__: JSON.stringify(lanAddresses()),
      __LAN_MODE__: JSON.stringify(mode === 'lan'),
    },
  }
})
