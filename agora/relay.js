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

import { networkInterfaces } from 'node:os'
import { WebSocketServer, WebSocket } from 'ws'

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
  const describe = (server) =>
    server.middlewares.use('/api/lan', (req, res) => {
      const body = { lan: server.config.mode === 'lan', addresses: lanAddresses(), port: server.httpServer?.address()?.port ?? null }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body))
    })

  return {
    name: 'room-relay',
    configureServer: (server) => {
      attach(server.httpServer)
      describe(server)
    },
    configurePreviewServer: (server) => {
      attach(server.httpServer)
      describe(server)
    },
  }
}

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
