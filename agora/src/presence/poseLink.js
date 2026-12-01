// Sends this player's pose to the other window and keeps the latest pose
// that came back. Its own channel, separate from the game state: poses
// arrive ~20× a second and are read straight from a plain object in the draw
// loop, so they never trigger a React render.
//
// A message is only numbers: { from, points: [x, y, c, …] | null, hand: [x, y, …] | null, aspect, hidden }.
// `hand`: the 21 points of one hand (src/hands/), so the other hall sees the
// fingers too.
// A second kind of message carries the silhouette: { from, kind: 'image',
// image: { cols, rows, data } } — the 48 × 36 person-only image from
// presence/silhouette.js, already unrecognisable before it's sent.
// Goes over src/net/transport.js (this Mac or the network), like the game state.

import { createTransport } from '../net/transport'
import { decodeImage, encodeImage } from './silhouette'

const CHANNEL = 'poc2-room-presence'
const SEND_EVERY_MS = 50

export function createPoseLink(player) {
  const remote = { points: null, hand: null, aspect: 4 / 3, hidden: false, at: 0, image: null, imageAt: 0 }
  let lastSent = 0

  const transport = createTransport(CHANNEL, {
    onMessage: (msg) => {
      if (msg.from === player) return
      if (msg.kind === 'image') {
        remote.image = decodeImage(msg.image)
        remote.imageAt = performance.now()
        return
      }
      remote.points = msg.points
      remote.hand = msg.hand ?? null
      remote.aspect = msg.aspect ?? remote.aspect
      remote.hidden = !!msg.hidden
      remote.at = performance.now()
    },
  })

  return {
    remote,
    send(points, aspect, hidden, hand = null) {
      const now = performance.now()
      if (now - lastSent < SEND_EVERY_MS) return
      lastSent = now
      transport.send({
        from: player,
        points: hidden || !points ? null : Array.from(points, (v) => Math.round(v * 1000) / 1000),
        hand: hidden || !points || !hand ? null : hand.map((v) => Math.round(v * 1000) / 1000),
        aspect,
        hidden,
      })
    },
    sendImage(image) {
      transport.send({ from: player, kind: 'image', image: image ? encodeImage(image) : null })
    },
    close: () => transport.close(),
  }
}
