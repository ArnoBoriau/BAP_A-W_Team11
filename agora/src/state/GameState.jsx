// Shared game state across the two windows.
//
// Every window applies actions locally and sends the full resulting state;
// the receiver keeps it if its version is newer. A window that (re)connects
// says "hello" and the other window answers with its current state.
//
// The messages go over src/net/transport.js: a BroadcastChannel when both
// windows are on this Mac, or the WebSocket relay for two MacBooks. The
// messages are the same either way.
//
// Presence (the pulse mechanism, see src/presence/presence.js): every message
// also says whether this window's player is actually standing at the screen
// (`here`). The game only plays while both players are here; otherwise
// <WaitingScreen> covers the room.
//
// Particles screens (ui/ParticlesScreen.jsx) listen on the same channel. They
// say hello and get the state, but never count as the other player. A window
// also sends what its player picked but didn't send yet (`preview`: a material
// on the picker, a place in the room), so their hall's particles answer every
// click, not just the moves.
//
// The computer (src/state/computer.js) fills in for an empty hall, on its own:
//   - you're here and the other hall stays empty for FALLBACK_MS → the computer joins
//   - the other hall's player walks away mid-game → the computer takes over at once
//   - someone steps up in the other hall → the computer steps aside, they play on
// The window with the computer plays both sides: the computer is always
// "here", and its moves are made locally. Every message says so (`computer`),
// so the real other window knows it has been replaced: it shows "Jump in!" and
// keeps its player's presence going, which is what hands the game back.
//
// Restarting is done from the launcher (ui/Launcher.jsx), never from a
// player's screen: it sends `reset` with a seed, and both player windows
// start a new house with it (the same seed, so the same first offer).
//
// Joining shows a short brief before the game is playable: `brief`, the
// meeting screen (WaitingScreen.jsx): both cameras big in the middle, who
// joined, "The game starts in a moment". The gesture intro (`intro`,
// ui/HandIntro.jsx) comes after it, and the game waits for that too:
//   pulse (waiting) → meeting (partner or computer) → gesture intro → game
// A handover in the middle of a game doesn't: a short `notice` says what
// happened and the game carries on.
//
// The state itself lives in the Zustand store (state/store.js), which also
// works out the handovers above. This component only wires it up: the
// messages, the heartbeat and the timers. It renders nothing.

import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { GAME_CHANNEL, isFinished, newHouseId, newSeed, other } from './game'
import { saveHouse } from './saveHouse'
import { computerMove, CHOOSE_MS, FIRST_CHOOSE_MS, PLACE_MS, THINK_MS } from './computer'
import { advertisesComputer, connectWire, lastPreview, sendOnWire, useGame } from './store'
import { createTransport } from '../net/transport'
import { knowsMaterials } from '../net/materials'
import { HOUSE_S } from '../scene/Room'

const STALE_MS = 3000
export const FALLBACK_MS = 8000 // alone this long, the computer joins
export const BRIEF_MS = 6000 // the meeting: "The other hall has joined"
export const FINISH_MS = 20000 // a finished house stays this long (the last reveal, 10 s, and the house, 10 s), then it goes down and a new one comes up
const NOTICE_MS = 4000 // "Hall B left, the computer takes over"

const now = () => new Date().toISOString()

export function GameSync() {
  const { player, opponent, game, computer, replaced, here, people, playing, brief, meeting, notice, peerHere, peerOnline } = useGame(
    useShallow((s) => ({
      player: s.player,
      opponent: s.opponent,
      game: s.game,
      computer: s.computer,
      replaced: s.replaced,
      here: s.here,
      people: s.people,
      playing: s.playing,
      brief: s.brief,
      meeting: s.meeting,
      notice: s.notice,
      peerHere: s.peerHere,
      peerOnline: s.peerOnline,
    })),
  )

  // Alone at the screen for a while: the computer joins.
  useEffect(() => {
    if (computer || replaced || !here || people) return
    const timer = setTimeout(() => useGame.getState().update({ computer: true }), FALLBACK_MS)
    return () => clearTimeout(timer)
  }, [computer, replaced, here, people])

  // The brief counts down from the moment it shows.
  useEffect(() => {
    if (!meeting) return
    const timer = setTimeout(() => useGame.getState().update({ brief: null }), BRIEF_MS)
    return () => clearTimeout(timer)
  }, [meeting, brief])

  // Starting over with a new house, in both windows (the same seed and house).
  // lobby: everybody has gone, so the next visitors begin from the waiting
  // screen: no computer, no brief. Otherwise (a finished house) the players
  // stay, and so do the roles: only the house is new.
  // One window decides, so the two don't deal different houses: player A's,
  // or the only one there is.
  const leads = player === 'A' || !peerOnline
  const finished = isFinished(game)
  const fresh = game.round === 1 && game.phase === 'material' && game.moves.length === 0
  useEffect(() => {
    if (!leads) return
    const startOver = (lobby) => {
      const { game, update, dispatch, player } = useGame.getState()
      const seed = newSeed()
      const houseId = newHouseId()
      const version = game.version + 1
      dispatch({ type: 'reset', seed, houseId, version, keepRoles: !lobby })
      // everybody gone: no computer, no brief. Else the new house comes up where the old one went down.
      if (lobby) update({ computer: false, brief: null, notice: null, houseOut: Infinity, houseAt: 0 })
      else update({ houseOut: Infinity, houseAt: performance.now() })
      sendOnWire({ from: player, type: 'reset', here: useGame.getState().here, computer: advertisesComputer(useGame.getState()), ready: useGame.getState().playing, seed, houseId, version, lobby, keepRoles: !lobby })
    }
    // Everybody has walked away: the game starts again from the waiting screen.
    if (!here && !peerHere && (computer || !fresh)) {
      startOver(true)
      return
    }
    // The house is finished (and saved: saveHouse runs on every placement): a new one after a while.
    if (!finished) return
    let swap
    const timer = setTimeout(() => {
      // the finished house goes down (in both windows), then the next one comes up
      const { update, player, here, playing } = useGame.getState()
      update({ houseOut: performance.now() })
      sendOnWire({ from: player, type: 'down', here, computer: advertisesComputer(useGame.getState()), ready: playing })
      swap = setTimeout(() => {
        saveHouse(useGame.getState().game)
        startOver(false)
      }, HOUSE_S * 1000 + 300)
    }, FINISH_MS)
    return () => {
      clearTimeout(timer)
      clearTimeout(swap)
    }
  }, [leads, here, peerHere, computer, fresh, finished, game.houseId])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => useGame.getState().update({ notice: null }), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const store = useGame.getState
    const { update, dispatch } = store()
    let otherSeenAt = 0
    // What every message says about this window.
    const say = (type, extra) => {
      const s = store()
      ch.send({ from: player, type, here: s.here, computer: advertisesComputer(s), ready: s.playing, ...extra })
    }
    const lost = () => update({ peerOnline: false, peerHere: false, peerComputer: false, peerReady: false })

    const ch = createTransport(GAME_CHANNEL, {
      onMessage: (msg) => {
        if (!msg || msg.from === player) return
        // Anyone else (a particles screen) only listens: give it the state,
        // but it isn't the other player, so it doesn't count for presence.
        if (msg.from !== other(player)) {
          if (msg.type === 'reset') dispatch({ type: 'reset', seed: msg.seed, houseId: msg.houseId })
          if (msg.type === 'hello') {
            say('state', { game: store().game })
            say('preview', { preview: lastPreview() })
          }
          return
        }
        otherSeenAt = performance.now()
        // The other window starts over (everybody left, or the house is finished).
        if (msg.type === 'reset') {
          dispatch({ type: 'reset', seed: msg.seed, houseId: msg.houseId, version: msg.version, keepRoles: msg.keepRoles })
          if (msg.lobby) update({ computer: false, brief: null, notice: null, houseOut: Infinity, houseAt: 0 })
          else update({ houseOut: Infinity, houseAt: performance.now() })
        }
        // …and its finished house goes down.
        if (msg.type === 'down') update({ houseOut: performance.now() })
        update({
          peerOnline: true,
          peerComputer: !!msg.computer,
          peerReady: !!msg.ready,
          ...(typeof msg.here === 'boolean' && { peerHere: msg.here }),
        })
        // While the computer plays the other side, the real other window
        // only watches: don't let it change our game.
        if (msg.type === 'state' && !store().computer && knowsMaterials(msg.game)) dispatch({ type: 'sync', game: msg.game })
        if (msg.type === 'hello') say('state', { game: store().game })
      },
      onStatus: (status) => {
        update({ link: status })
        if (status !== 'open') return lost()
        // (Re)connected: ask for the other side's state and offer ours.
        say('hello')
        say('state', { game: store().game })
      },
    })
    const unwire = connectWire((msg) => ch.send(msg))

    // Every change to the game goes out (the state we adopted from a sync
    // too, harmless), and every placement to the archive. Arriving, leaving
    // or the computer taking over goes out right away.
    const unsubscribe = useGame.subscribe((s, prev) => {
      if (s.game !== prev.game) {
        say('state', { game: s.game })
        saveHouse(s.game)
      }
      if (s.here !== prev.here || advertisesComputer(s) !== advertisesComputer(prev) || s.playing !== prev.playing) say('ping')
    })

    // Heartbeat, so each window knows whether the other one is still open.
    const beat = setInterval(() => {
      say('ping')
      if (performance.now() - otherSeenAt > STALE_MS) lost()
    }, 1000)

    return () => {
      clearInterval(beat)
      unsubscribe()
      unwire()
      ch.close()
    }
  }, [player])

  // The computer's turn: think for a moment, then move. Only while the game
  // plays, so it waits too when this player walks away.
  useEffect(() => {
    if (!computer || !playing) return
    const action = computerMove(game, opponent)
    if (!action) return
    const [min, max] =
      game.phase === 'place' ? PLACE_MS : game.phase === 'material' ? (game.lastMove ? CHOOSE_MS : FIRST_CHOOSE_MS) : THINK_MS
    const timer = setTimeout(
      () => useGame.getState().dispatch({ ...action, at: now(), computer: opponent }),
      min + Math.random() * (max - min),
    )
    return () => clearTimeout(timer)
  }, [computer, playing, game, opponent])

  return null
}
