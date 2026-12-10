// The built game, as it runs at the event (`npm run build`, then `npm run serve`;
// the Agora app does both). Two doors to one server:
//
//   https://<this-mac>:4174   for the other computers on the Wi-Fi: https, or
//                             their browser won't allow the camera (self-signed,
//                             so it warns once)
//   http://localhost:4173     for this Mac: localhost may use the camera without
//                             https, so no warning here. It passes everything on
//                             to the https server, the relay's sockets too, so
//                             both players meet in one relay.
//
// When it's up it prints one line of JSON, for the app to read:
//   {"ready":{"local":"http://localhost:4173","lan":["https://192.168.1.20:4174"]}}
//
//   AGORA_PORT=5000 npm run serve   → 5000 and 5001

import http from 'node:http'
import https from 'node:https'
import tls from 'node:tls'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { lanAddresses } from '../relay.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const LOCAL_PORT = Number(process.env.AGORA_PORT) || 4173
const LAN_PORT = LOCAL_PORT + 1

if (!existsSync(`${root}dist/index.html`)) {
  console.error('There is no build yet: run `npm run build` first.')
  process.exit(1)
}

// The real server: Vite's preview of dist/, with the relay, houses, materials
// and database console (vite.config.js), open to the Wi-Fi over https.
const server = await preview({
  root,
  mode: 'lan',
  logLevel: 'warn',
  preview: { host: true, port: LAN_PORT, strictPort: true, open: false },
})

// This Mac's door: plain http on localhost, passed on to the https server.
const upstream = { host: '127.0.0.1', port: LAN_PORT, rejectUnauthorized: false } // our own self-signed certificate
const local = http.createServer((req, res) => {
  const forward = https.request({ ...upstream, method: req.method, path: req.url, headers: req.headers }, (reply) => {
    res.writeHead(reply.statusCode, reply.headers)
    reply.pipe(res)
  })
  forward.on('error', () => res.headersSent || res.writeHead(502).end())
  req.pipe(forward)
})
// WebSockets (the relay): the same request, over TLS, then both ways.
local.on('upgrade', (req, socket, head) => {
  const tunnel = tls.connect(upstream, () => {
    const headers = []
    for (let i = 0; i < req.rawHeaders.length; i += 2) headers.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`)
    tunnel.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headers.join('\r\n')}\r\n\r\n`)
    if (head.length) tunnel.write(head)
    socket.pipe(tunnel).pipe(socket)
  })
  const close = () => {
    socket.destroy()
    tunnel.destroy()
  }
  tunnel.on('error', close)
  socket.on('error', close)
})
await new Promise((resolve, reject) => {
  local.once('error', reject)
  local.listen(LOCAL_PORT, '127.0.0.1', resolve)
})

const ready = {
  local: `http://localhost:${LOCAL_PORT}`,
  lan: lanAddresses().map((ip) => `https://${ip}:${LAN_PORT}`),
}
console.log(JSON.stringify({ ready }))

// Closing waits for open connections (a browser's keep-alive, the relay's
// sockets): give it a moment, then go anyway.
const stop = () => {
  local.close()
  server.close().finally(() => process.exit(0))
  setTimeout(() => process.exit(0), 1000).unref()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
