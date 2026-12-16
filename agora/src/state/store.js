// The player window's state, in one Zustand store: the game, who is where,
// and what the screen shows before playing. GameState.jsx keeps it in sync
// with the other window and runs the timers; components read it with
//
//   const game = useGame((s) => s.game)
//   const { game, role } = useGame(useShallow((s) => ({ game: s.game, role: s.role })))
//
// so each one only re-renders when what it reads changes. Outside React
// (transport callbacks, timers) use useGame.getState(): always current, no refs.
//
// The store keeps the raw facts (the `facts` below). Everything that follows
// from them (`together`, `playing`, `role`…) and the computer stepping in and
// out is worked out by settle(), on every change, so a component never sees
// a half-updated state: a handover never flashes the waiting screen.

import { create } from 'zustand'
import { initialGame, reducer, activePlayer, other } from './game'

const now = () => new Date().toISOString()

const facts = {
  player: 'A', // this window's player (App.jsx sets it from the URL before rendering)
  game: initialGame,
  link: 'connecting', // connecting | open | offline
  peerOnline: false, // the other player's window is open
  peerHere: false, // ...and its player stands at the screen
  peerComputer: false, // ...and it plays us with the computer: we've been replaced
  peerReady: false, // ...and it is playing: past its meeting and gesture intro
  seen: false, // the camera sees this player (PresenceTile)
  faked: false, // P key: pretend someone is here, for testing
  computer: false, // the opponent is the computer (in this window)
  brief: null, // null | 'person' | 'computer' | 'arrived': shown before playing
  notice: null, // null | 'left' | 'joined': a handover mid-game
  intro: false, // the gesture intro is still to come or playing (HandIntro.jsx)
  introStep: 0, // …and which of its steps it is on (0…4): the glitch lines are somewhere else on each
  // The start's particle transitions (ui/introParticles.js): 'meet' while the
  // pulse's particles form the meeting's cameras, 'in' while the cameras turn
  // back into particles (the tiles hide for both), 'out' while the particles
  // go to the game (the house renders at full speed).
  transition: null,
  // When the particle ring under the house starts to fade in (performance.now()),
  // or null: not yet (scene/ParticleRing.jsx).
  ringAt: null,
  // When the house starts to come up out of its platform (performance.now()):
  // 0 = it's there, Infinity = not yet (scene/Room.jsx).
  houseAt: 0,
  // When it starts to go down again (a finished house, before the next one): Infinity = not.
  houseOut: Infinity,
  // What settle() saw last time, to tell joining from a handover.
  last: { people: false, together: false, replaced: false, here: false },
  // How far "we see you, hold on" is (0…1), written every frame by the
  // PresenceTile and read by the WaitingScreen. Mutated in place, never set:
  // nothing re-renders for it.
  meter: { progress: 0 },
}

// What this window tells the other one about the computer. Once a person is
// at the other screen it says "no computer" so that window can start its
// meeting and intro, even though the computer keeps playing here until
// that person is ready (see settle).
export const advertisesComputer = (s) => s.computer && !(s.peerOnline && s.peerHere && s.link === 'open')

// What follows from the facts.
function derive(s) {
  const here = s.seen || s.faked
  // Replaced by the other window's computer (and not playing the computer
  // ourselves: then both windows simply play their own game).
  const replaced = s.peerComputer && !s.computer
  // A real person in each hall, both at their screen.
  const people = here && s.link === 'open' && s.peerOnline && s.peerHere
  const together = here && !replaced && (s.computer || people)
  return {
    opponent: other(s.player),
    here,
    replaced,
    people,
    together, // both players are here (or the computer)
    // and the meeting and the gesture intro after it are over: the game takes input
    playing: together && !s.brief && !s.intro,
    meeting: !!s.brief, // the brief shows: both cameras big in the middle
    // "the other player", whether that's a person or the computer
    otherOnline: s.computer || s.peerOnline,
    otherHere: s.computer || s.peerHere,
    myTurn: activePlayer(s.game) === s.player,
    // This turn's role decides the whole screen: the giver gets the
    // full-screen material picker, the placer gets the room.
    role: s.game.giver === s.player ? 'giver' : 'placer',
  }
}

// The computer steps in and out (see the top of GameState.jsx), and joining
// shows the brief. Repeats until nothing changes (a handover takes two steps).
export function settle(state) {
  let s = state
  for (let i = 0; i < 4; i++) {
    const d = derive(s)
    if (s.computer && s.peerOnline && s.peerHere && (s.peerReady || !d.playing) && s.link === 'open') {
      // A real person stepped up in the other hall. If we're already playing,
      // the computer keeps playing against us until they're done with their
      // meeting and intro. If we're still in ours too, it steps out right away.
      s = { ...s, computer: false, notice: 'joined' }
    } else if (!s.computer && !d.replaced && s.last.people && !d.people && d.here) {
      // They walked away mid-game: still together, so no brief.
      s = { ...s, computer: true, notice: 'left', last: { ...s.last, people: d.people, together: true, replaced: d.replaced } }
    } else if (s.last.people !== d.people || s.last.together !== d.together || s.last.replaced !== d.replaced) {
      // Joining (not a handover): show who joined and how a round works.
      let brief = s.brief
      if (d.together && !s.last.together) brief = s.computer ? 'computer' : s.last.replaced ? 'arrived' : 'person'
      if (!d.together) brief = null
      // Someone stepped up in the other hall while this player was already
      // waiting (not the one who just arrived): tell them with a popup too.
      const notice = brief === 'person' && s.last.here ? 'joined' : s.notice
      s = { ...s, brief, notice, last: { ...s.last, people: d.people, together: d.together, replaced: d.replaced } }
    } else {
      return { ...s, ...d, last: { ...s.last, here: d.here } }
    }
  }
  return { ...s, ...derive(s), last: { ...s.last, here: derive(s).here } }
}

// Things GameState.jsx plugs in: sending to the other window and particles screens.
const wire = { send: null, preview: null }
export const connectWire = (send) => {
  wire.send = send
  return () => (wire.send = null)
}
export const sendOnWire = (msg) => wire.send?.(msg)
// This player's latest unsent pick, for particles screens that say hello later.
export const lastPreview = () => wire.preview

export const useGame = create((set, get) => {
  // Every write goes through here: skip it when nothing changes (setSeen
  // runs every frame), else settle what follows from it.
  const update = (partial) => {
    const s = get()
    const patch = typeof partial === 'function' ? partial(s) : partial
    if (Object.keys(patch).every((k) => Object.is(s[k], patch[k]))) return
    set(settle({ ...s, ...patch }), true)
  }
  const dispatch = (action) => update((s) => ({ game: reducer(s.game, action) }))

  return {
    ...settle(facts),
    update,
    dispatch,
    setSeen: (seen) => update({ seen }),
    setIntro: (intro) => update({ intro }),
    setTransition: (transition) => update({ transition }),
    setRing: (ringAt) => update({ ringAt }),
    setHouse: (houseAt) => update({ houseAt }),
    toggleFake: () => update((s) => ({ faked: !s.faked })),
    // What this player picked but didn't send yet: { round, materialId, surfaceId }
    // (the giver: the material they clicked last; the placer: the one they use).
    // Only particles screens use it; the other player's window ignores it.
    preview: (pick) => {
      wire.preview = pick
      const s = get()
      sendOnWire({ from: s.player, type: 'preview', here: s.here, computer: advertisesComputer(s), ready: s.playing, preview: pick })
    },
    sendMaterials: (materialIds) => dispatch({ type: 'sendMaterials', player: get().player, materialIds, at: now() }),
    placeMaterial: (materialId, surfaceId) => {
      const { player, computer, opponent } = get()
      dispatch({ type: 'placeMaterial', player, materialId, surfaceId, at: now(), computer: computer ? opponent : null })
    },
  }
})

// Before the first render (App.jsx): which player this window is.
export const setPlayer = (player) => useGame.getState().update({ player })
