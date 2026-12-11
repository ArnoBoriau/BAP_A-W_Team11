// WebSocket relay (same idea as tests/websockets/server.js), as a Vite plugin
// so it runs inside the dev server: one command, no second server or port.
//
//   wss://<this-mac>:5173/relay/<channel>
//
// Every message is forwarded to all *other* clients on the same channel.
// The game state and the poses each use their own channel.
//
//   GET /api/lan   { lan, addresses, port }: is this server open to the Wi-Fi,
//                  on which addresses and port. Asked when the launcher opens,
//                  so a new Wi-Fi address never needs a new build.
//   POST /api/lan  plain `npm run dev` (this Mac only): open it to the Wi-Fi
//                  now, no restart. The launcher asks when "Two computers" is
//                  chosen. Answers like GET, once it's open.
//
// Opening adds a second door, as scripts/serve.mjs does: https on every
// address (browsers only allow the camera on https or localhost), passing
// everything on to the dev server on this Mac, the relay's sockets and Vite's
// own too. So both players still meet in one relay. It stays open until the
// dev server stops.

import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import path from 'node:path'
import { networkInterfaces } from 'node:os'
import { getCertificate } from '@vitejs/plugin-basic-ssl'
import { WebSocketServer, WebSocket } from 'ws'

// Marks a request that came in through the door, i.e. from the Wi-Fi.
const VIA_DOOR = 'x-agora-door'

export function relay() {
  const attach = (httpServer) => {
    if (!httpServer) return
    const wss = new WebSocketServer({ noServer: true })

    httpServer.on('upgrade', (req, socket, head) => {
      const { pathname } = new URL(req.url, 'http://x')
      if (!pathname.startsWith('/relay/')) return // leave Vite's own HMR socket alone
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.channel = pathname
        wss.emit('connection', ws, req)
      })
    })

    wss.on('connection', (ws, req) => {
      log(`+ ${req.socket.remoteAddress} on ${ws.channel} (${wss.clients.size} open)`)
      ws.on('message', (data, isBinary) => {
        for (const client of wss.clients) {
          if (client !== ws && client.channel === ws.channel && client.readyState === WebSocket.OPEN) {
            client.send(data, { binary: isBinary })
          }
        }
      })
      ws.on('close', () => log(`- ${req.socket.remoteAddress} left ${ws.channel}`))
    })
  }

  // `npm run dev:lan` and `npm run serve` run in mode "lan": open to the Wi-Fi, over https.
  // Plain `npm run dev` can open a door to it on request (POST).
  const describe = (server, { canOpen }) => {
    let door = null // { port } once open; a promise while opening
    const body = () => {
      const lan = server.config.mode === 'lan'
      return {
        lan: lan || !!door?.port,
        canOpen: canOpen && !lan,
        addresses: lanAddresses(),
        port: door?.port ?? server.httpServer?.address()?.port ?? null,
      }
    }
    server.middlewares.use('/api/lan', async (req, res) => {
      const reply = (status, data) =>
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(data))
      if (req.method === 'POST') {
        // Only from this Mac, never from the Wi-Fi.
        if (req.headers[VIA_DOOR] || !isLoopback(req.socket.remoteAddress)) return reply(403, { error: 'only from this computer' })
        if (!body().canOpen) return reply(200, body())
        try {
          door ??= openDoor(server).then((port) => (door = { port }))
          await door
        } catch (error) {
          door = null
          log(`couldn't open to the Wi-Fi: ${error.message}`)
          return reply(500, { ...body(), error: error.message })
        }
      }
      reply(200, body())
    })
  }

  return {
    name: 'room-relay',
    configureServer: (server) => {
      attach(server.httpServer)
      describe(server, { canOpen: true })
    },
    configurePreviewServer: (server) => {
      attach(server.httpServer)
      describe(server, { canOpen: false })
    },
  }
}

// The https door for the Wi-Fi in front of the dev server. Resolves with its
// port: the dev server's port + 100 (5273 next to 5173), or any free one.
async function openDoor(server) {
  const upstream = server.httpServer?.address()
  if (!upstream || typeof upstream === 'string') throw new Error('the dev server is not listening yet')
  const target = { host: upstream.address, port: upstream.port }
  const pem = await getCertificate(path.join(server.config.cacheDir, 'basic-ssl'))

  const door = https.createServer({ key: pem, cert: pem }, (req, res) => {
    const forward = http.request({ ...target, method: req.method, path: req.url, headers: { ...req.headers, [VIA_DOOR]: '1' } }, (reply) => {
      res.writeHead(reply.statusCode, reply.headers)
      reply.pipe(res)
    })
    forward.on('error', () => res.headersSent || res.writeHead(502).end())
    req.pipe(forward)
  })
  // WebSockets (the relay, Vite's hot reload): the same request, then both ways.
  door.on('upgrade', (req, socket, head) => {
    const tunnel = net.connect(target, () => {
      const headers = [`${VIA_DOOR}: 1`]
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

  const listen = (port) =>
    new Promise((resolve, reject) => {
      door.once('error', reject)
      door.listen(port, '0.0.0.0', () => {
        door.off('error', reject)
        resolve(door.address().port)
      })
    })
  const port = await listen(upstream.port + 100).catch(() => listen(0))
  server.httpServer.once('close', () => door.close())
  for (const ip of lanAddresses()) log(`open to the Wi-Fi: https://${ip}:${port}`)
  return port
}

const isLoopback = (address) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)

const log = (msg) => console.log(`[relay] ${msg}`)

// This computer's addresses on the local network, so the launcher can show the
// link to open on the other one. Not 169.254.x.x: an address a computer gives
// itself when there's no network (Windows has a few), which nobody can reach.
export function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address)
}
