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
// And on this Mac's Wi-Fi address only, the wrong ports someone may type on the
// other computer: 4173 (this Mac's own) and 5173 (`npm run dev`'s). Plain http
// there is sent on to https://<this-mac>:4174, https is passed straight to it.
//
// When it's up it prints one line of JSON, for the app to read:
//   {"ready":{"local":"http://localhost:4173","lan":["https://192.168.1.20:4174"]}}
//
//   AGORA_PORT=5000 npm run serve   → 5000 and 5001

import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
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

// The wrong ports, on the Wi-Fi addresses (not 0.0.0.0: 127.0.0.1:4173 is
// this Mac's door). Checked again every few seconds: a new Wi-Fi gives a new
// address. A port that's taken (the dev server running too) is skipped.
const WRONG_PORTS = [...new Set([LOCAL_PORT, 5173])].filter((port) => port !== LAN_PORT)
const redirect = http.createServer((req, res) => {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '') || lanAddresses()[0]
  res.writeHead(302, { Location: `https://${host}:${LAN_PORT}${req.url}`, 'Cache-Control': 'no-store' }).end()
})
const wrongDoors = []
const wrongBound = new Set() // "ip:port" tried, open or not
const openWrongDoors = () => {
  for (const ip of lanAddresses()) {
    for (const port of WRONG_PORTS) {
      const key = `${ip}:${port}`
      if (wrongBound.has(key)) continue
      wrongBound.add(key)
      const door = net.createServer((socket) => {
        socket.on('error', () => socket.destroy())
        socket.once('data', (chunk) => {
          if (chunk[0] === 0x16) {
            // TLS: someone typed https. Hand it to the real https server as is.
            const tunnel = net.connect(LAN_PORT, '127.0.0.1', () => {
              tunnel.write(chunk)
              socket.pipe(tunnel).pipe(socket)
            })
            tunnel.on('error', () => socket.destroy())
            socket.on('close', () => tunnel.destroy())
          } else {
            // Plain http: send the browser on to the right link.
            socket.unshift(chunk)
            redirect.emit('connection', socket)
          }
        })
      })
      door.on('error', () => {}) // taken: skip it
      door.listen(port, ip, () => wrongDoors.push(door))
    }
  }
}
openWrongDoors()
setInterval(openWrongDoors, 5000).unref()

const ready = {
  local: `http://localhost:${LOCAL_PORT}`,
  lan: lanAddresses().map((ip) => `https://${ip}:${LAN_PORT}`),
}
console.log(JSON.stringify({ ready }))

// Closing waits for open connections (a browser's keep-alive, the relay's
// sockets): give it a moment, then go anyway.
const stop = () => {
  local.close()
  for (const door of wrongDoors) door.close()
  server.close().finally(() => process.exit(0))
  setTimeout(() => process.exit(0), 1000).unref()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
