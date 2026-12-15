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
//                  now, if it isn't yet. The launcher asks when "Two computers"
//                  is chosen. Answers like GET, once it's open.
//
// Plain `npm run dev` opens a second door as soon as it's up, as
// scripts/serve.mjs does: https on this computer's Wi-Fi address, on 5173 as
// with `npm run dev:lan` (5273 too, as a spare), since browsers only allow the
// camera on https or localhost. It passes everything
// on to the dev server on this Mac, the relay's sockets and Vite's own too. So
// both players still meet in one relay, and the other computer can join
// without the launcher on this Mac having opened anything first. It stays
// open until the dev server stops (and opens again when it restarts).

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
  // Plain `npm run dev` opens a door to it when it's up, or on request (POST).
  // Returns `open`, which opens the door if it isn't yet.
  const describe = (server, { canOpen }) => {
    let door = null // { port } once open; a promise while opening
    const lan = () => server.config.mode === 'lan'
    const body = () => ({
      lan: lan() || !!door?.port,
      canOpen: canOpen && !lan() && !door?.port,
      addresses: lanAddresses(),
      port: door?.port?.() ?? server.httpServer?.address()?.port ?? null,
    })
    const open = async () => {
      if (!canOpen || lan()) return
      try {
        door ??= openDoor(server).then((port) => (door = { port }))
        await door
      } catch (error) {
        door = null
        log(`couldn't open to the Wi-Fi: ${error.message}`)
        throw error
      }
    }
    server.middlewares.use('/api/lan', async (req, res) => {
      const reply = (status, data) =>
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(data))
      if (req.method === 'POST') {
        // Only from this Mac, never from the Wi-Fi.
        if (req.headers[VIA_DOOR] || !isLoopback(req.socket.remoteAddress)) return reply(403, { error: 'only from this computer' })
        try {
          await open()
        } catch (error) {
          return reply(500, { ...body(), error: error.message })
        }
      }
      reply(200, body())
    })
    return open
  }

  return {
    name: 'room-relay',
    configureServer: (server) => {
      attach(server.httpServer)
      const open = describe(server, { canOpen: true })
      // Open to the Wi-Fi as soon as the dev server listens, so the other
      // computer never waits on the launcher here. Failing is only logged:
      // the launcher tries again (POST) and says so if it still can't.
      server.httpServer?.once('listening', () => open().catch(() => {}))
    },
    configurePreviewServer: (server) => {
      attach(server.httpServer)
      describe(server, { canOpen: false })
    },
  }
}

// The https door for the Wi-Fi in front of the dev server. It answers on the
// dev server's own port (5173) on this computer's Wi-Fi addresses, so the
// other computer uses the same link as with `npm run dev:lan`, and on that
// port + 100 (5273) on every address, in case 5173 can't be had there.
// Resolves with `port()`: the port to put in the link for the other computer.
async function openDoor(server) {
  const upstream = server.httpServer?.address()
  if (!upstream || typeof upstream === 'string') throw new Error('the dev server is not listening yet')
  const target = { host: upstream.address, port: upstream.port }
  const pem = await getCertificate(path.join(server.config.cacheDir, 'basic-ssl'))

  const onRequest = (req, res) => {
    const forward = http.request({ ...target, method: req.method, path: req.url, headers: { ...req.headers, [VIA_DOOR]: '1' } }, (reply) => {
      res.writeHead(reply.statusCode, reply.headers)
      reply.pipe(res)
    })
    forward.on('error', () => res.headersSent || res.writeHead(502).end())
    req.pipe(forward)
  }
  // WebSockets (the relay, Vite's hot reload): the same request, then both ways.
  const onUpgrade = (req, socket, head) => {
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
  }

  const doors = []
  const listen = (port, host) =>
    new Promise((resolve, reject) => {
      const door = https.createServer({ key: pem, cert: pem }, onRequest)
      door.on('upgrade', onUpgrade)
      door.once('error', reject)
      door.listen(port, host, () => {
        door.off('error', reject)
        door.on('error', () => {})
        doors.push(door)
        resolve(door.address().port)
      })
    })

  const spare = await listen(upstream.port + 100, '0.0.0.0').catch(() => listen(0, '0.0.0.0'))

  // The same port as this Mac, one door per Wi-Fi address (not 0.0.0.0, so
  // 127.0.0.1 stays the dev server's). Checked again every few seconds: a new
  // Wi-Fi gives a new address.
  const samePort = new Map() // address → true once open, a promise while trying
  const openSamePort = async () => {
    for (const ip of lanAddresses()) {
      if (samePort.has(ip)) continue
      const trying = listen(upstream.port, ip).then(
        () => samePort.set(ip, true),
        (error) => {
          samePort.delete(ip)
          if (!failed.has(ip)) log(`couldn't open https://${ip}:${upstream.port} (${error.code ?? error.message}), use :${spare}`)
          failed.add(ip)
        },
      )
      samePort.set(ip, trying)
      await trying
    }
  }
  const failed = new Set()
  await openSamePort()
  const timer = setInterval(openSamePort, 5000).unref()

  server.httpServer.once('close', () => {
    clearInterval(timer)
    for (const door of doors) door.close()
  })
  const port = () => {
    const ips = lanAddresses()
    return ips.length && ips.every((ip) => samePort.get(ip) === true) ? upstream.port : spare
  }
  for (const ip of lanAddresses()) log(`open to the Wi-Fi: https://${ip}:${port()}`)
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
