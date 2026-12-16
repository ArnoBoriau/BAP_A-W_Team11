// One page, four roles:
//   /?player=A          → player A's screen
//   /?player=B          → player B's screen
//   /?screen=particles&side=A  → hall A's particles: what player A's choices do
//   /?screen=particles&side=B  → hall B's (as many of each as you like, they only listen)
//   /?screen=dev        → dev mode: rapid-fire materials to test the surfaces
//   /                   → launcher to open them
//
// The flow, per hall (as in the designer's wireframes):
//   the pulse, to draw people in → the meeting: both cameras, the other hall
//   or the computer → the gesture intro (how to use your hands) → the game
//   giver:  choose 3 materials → send → "on their way" → see what the other
//           hall changed → "Now you place what they send"
//   placer: the house, waiting for materials → "materials have arrived" →
//           pick one + a part → apply → "your turn to choose materials"
// Each turn the two screens are different: the giver gets a full-screen
// material picker (no room), the placer gets the room. Roles swap per turn.
// Nobody in the other hall: the computer plays it (state/GameState.jsx).

import { useEffect, useState } from 'react'
import { PLAYERS, applyPlacement, fits, isFinished } from './state/game'
import { MATERIALS_BY_ID } from './config/materials'
import { OUTSIDE_ID, SURFACES_BY_ID, viewOf } from './config/room'
import { GameSync } from './state/GameState'
import { PREVIEW, startPreview } from './state/previewFinished'
import { setPlayer, useGame } from './state/store'
import { useShallow } from 'zustand/react/shallow'
import { RoomScene } from './scene/RoomScene'
import { GiveScreen } from './ui/GiveScreen'
import { PlacePanel, WaitingBar } from './ui/PlacePanel'
import { FloorButtons } from './ui/FloorButtons'
import { PresenceTile } from './ui/PresenceTile'
import { Launcher } from './ui/Launcher'
import { WaitingScreen } from './ui/WaitingScreen'
import { ParticlesScreen } from './ui/ParticlesScreen'
import { DevScreen } from './ui/DevScreen'
import { Interlude } from './ui/Interlude'
import { Callout } from './ui/Callout'
import { HudEffects } from './ui/HudEffects'
import { useArrivalHold } from './ui/useArrivalHold'
import { useSettle } from './ui/useSettle'
import { hudTargets } from './ui/hudTargets'
import { useDesignCard, useInterlude } from './ui/useInterlude'
import { Notices } from './ui/Notices'
import { HandInput } from './hands/HandInput'
import { LoadingScreen } from './ui/LoadingScreen'
import { HandIntro } from './ui/HandIntro'
import { ParticleLayer } from './ui/ParticleLayer'
import { GlitchLines } from './ui/GlitchLines'
import { PerfMeter } from './ui/PerfMeter'
import { HandReminder } from './ui/HandReminder'

const HINT_AFTER_MS = 12000 // nothing picked this long: the empty parts pulse

const params = new URLSearchParams(location.search)
const player = params.get('player')?.toUpperCase()
const screen = params.get('screen')
const side = params.get('side')?.toUpperCase() === 'B' ? 'B' : 'A'
const PERF = params.has('perf') // the readout of ui/PerfMeter.jsx

// The store knows which player this window is before anything renders.
if (PLAYERS.includes(player)) setPlayer(player)
if (PLAYERS.includes(player) && PREVIEW === 'finished') startPreview() // a test: see the end of a game (state/previewFinished.js)

export default function App() {
  if (screen === 'particles') return <ParticlesScreen side={side} />
  if (screen === 'dev') return <DevScreen />
  if (!PLAYERS.includes(player)) return <Launcher />

  return (
    <>
      <GameSync />
      <PlayerScreen player={player} />
    </>
  )
}

function PlayerScreen({ player }) {
  const { game, role, playing, transition, toggleFake, preview, together, meeting, intro, introStep } = useGame(useShallow((s) => ({ game: s.game, role: s.role, playing: s.playing, transition: s.transition, toggleFake: s.toggleFake, preview: s.preview, together: s.together, meeting: s.meeting, intro: s.intro, introStep: s.introStep })))
  const finished = isFinished(game)
  const step = useInterlude(game, player) // 'reveal' | 'switch' | null, after each placement
  // A material that comes in while the reveal or the card is on waits for them
  // to end: it's "on its way" (a moment) and received only then.
  const arrived = !finished && role === 'placer' && game.phase === 'place' && !step
  // Once the house is finished, both see it. While revealing what the other
  // hall did with your materials, you see the room too.
  const sentHold = step === 'sent' // the other hall was quick: "on its way" stays up a moment (useInterlude.js)
  // (The last move finishes the house: "on its way" still stays its moment, then the reveal, then the house: in that order.)
  const giving = (!finished || sentHold) && (role === 'giver' || sentHold) && step !== 'reveal'
  // Designing next, but the other hall is still choosing: say so, from the
  // reveal on (not only once it's over).
  const waitingFor = !finished && role === 'placer' && game.phase === 'material' && step !== 'switch' && !sentHold
  const held = useArrivalHold((waitingFor && step !== 'reveal') || arrived, arrived, game.round)
  const placing = arrived && !held
  const card = useDesignCard(placing && !game.lastMove, game.sentAt) // "It's your turn to design", in the first turn once the material is in (later: after the reveal)
  const shown = sentHold ? null : (step ?? (card ? 'switch' : null))
  const awaiting = waitingFor || held
  // Where the two glitch lines are: the design puts them elsewhere on each screen.
  // None on the screens where the 3D house is shown.
  const glitchPlace = !together || meeting ? 'lobby' : intro ? `step${introStep}` : shown === 'switch' || sentHold ? 'switch' : null
  const settleKey = awaiting && !step ? game.round : null
  const settling = useSettle(settleKey)

  // What the placer is trying: one of the materials they got, and a place for
  // it. Local until they apply it, and only for this turn (tied to the round,
  // so it clears itself).
  const [pick, setPick] = useState({ round: 0, materialId: null, surfaceId: null })
  const mine = placing && pick.round === game.round ? { ...pick } : { materialId: null, surfaceId: null }
  // Only one material came: nothing to choose, it's the one.
  if (placing && game.materialIds.length === 1) mine.materialId = game.materialIds[0]
  const material = mine.materialId ? MATERIALS_BY_ID[mine.materialId] : null
  // Anywhere in the house it fits.
  const canSelect = (surface) => !!material && fits(game, material, surface)
  const selectedId = mine.surfaceId
  const selection = {
    materialId: mine.materialId,
    surfaceId: selectedId,
    // Another material: keep the place if it fits there too.
    chooseMaterial: (materialId) => {
      const keep = selectedId && fits(game, MATERIALS_BY_ID[materialId], SURFACES_BY_ID[selectedId])
      setPick({ round: game.round, materialId, surfaceId: keep ? selectedId : null })
    },
    chooseSurface: (surfaceId) => setPick({ round: game.round, materialId: mine.materialId, surfaceId }),
  }

  // This player's hall sees the material on the picked place already (their
  // particles screen), before it's applied.
  useEffect(() => {
    if (placing) preview({ round: game.round, materialId: mine.materialId, surfaceId: selectedId })
  }, [preview, placing, game.round, mine.materialId, selectedId])

  // Nothing picked for a while: the empty parts the material fits start to
  // pulse (Surface.jsx), so a missing one is easy to find. Picking a part
  // stops it; the next turn starts the wait again.
  const [hintRound, setHintRound] = useState(-1)
  const waiting = placing && !!material && !selectedId
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setHintRound(game.round), HINT_AFTER_MS)
    return () => clearTimeout(timer)
  }, [waiting, game.round])
  const hint = waiting && hintRound === game.round

  // Preview the chosen material on the selected surface.
  const house = material && selectedId ? applyPlacement(game, selectedId, material.id) : game

  // Where the camera looks: the picked surface; else where the last material
  // went; at the start and once finished: the whole house.
  const focusId = finished ? null : step === 'reveal' ? game.lastMove.surfaceId : selectedId

  // A floor (or the outside) the player chose with the floor buttons: goes
  // before the focus until the next turn (picking a part keeps it, so you
  // stay where you were looking).
  // n counts the presses, so pressing the same view again glides back to it.
  const [look, setLook] = useState({ round: 0, id: null, n: 0 })
  const view = step !== 'reveal' && look.round === game.round && look.id ? { id: look.id, n: look.n } : null
  const currentView = view?.id ?? viewOf(SURFACES_BY_ID[focusId]?.roomId)
  const chooseView = (id) => setLook((l) => ({ round: game.round, id, n: l.n + 1 }))

  const targets = hudTargets(game)
  const hints = !step && !giving && !finished && !selectedId && currentView === OUTSIDE_ID
  const anchors = [
    step === 'reveal' && { surfaceId: game.lastMove.surfaceId, name: 'reveal' },
    hints && targets.facade && { surfaceId: targets.facade.id, name: 'facade' },
    hints && targets.upstairs && { surfaceId: targets.upstairs.id, name: 'upstairs' },
    hints && targets.visited && { surfaceId: targets.visited.id, name: 'visited' },
  ].filter(Boolean)

  useEffect(() => {
    document.title = `Player ${player}`
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea')) return
      const key = e.key.toLowerCase()
      if (key === 'f') {
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen?.()
      } else if (key === 'p') {
        toggleFake() // test without standing in front of the camera
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [player, toggleFake])

  // Until the game plays (both halls here, brief over), the room and the
  // panel can't be used: the waiting screen covers them and `inert` keeps
  // keyboard focus out too. Same for the panel during an interlude; during the
  // reveal the camera points to the change, but you can already look around
  // (not select a part: that waits for the panel). The room stays mounted
  // (paused) while giving, so swapping roles doesn't rebuild the scene; the
  // giver just never sees it.
  const live = playing && !shown
  const lookable = playing && shown !== 'switch'
  return (
    <main className="app">
      <div className="viewport" inert={!lookable || giving} hidden={giving}>
        {(!shown || shown === 'reveal') && <HudEffects bare={!!shown} />}
        <RoomScene
          active={!giving}
          idle={!playing && transition !== 'out'} // the intro's particles go to the house: draw it fully
          config={house.config}
          glazing={house.glazing}
          selectedId={step === 'reveal' ? game.lastMove.surfaceId : selectedId}
          focusId={focusId}
          view={view}
          onSelect={placing && live ? selection.chooseSurface : undefined}
          canSelect={canSelect}
          hint={hint}
          snap={step === 'reveal'}
          transparent={!shown || shown === 'reveal'}
          settleKey={settleKey}
          settling={settling}
          anchors={anchors}
        />
      </div>
      {!shown && (
        <div className="contents" inert={!live}>
          {giving ? (
            <GiveScreen sent={sentHold} />
          ) : (
            <>
              {hints && targets.facade && <Callout label="Facade empty" name="facade" run={370} drop={100} scale={1.1} />}
              {hints && targets.upstairs && <Callout label="Look upstairs" name="upstairs" run={87} drop={148} up scale={1.1} />}
              {hints && targets.visited && <Callout name="visited" run={116} drop={46} up right stat={{ caption: 'Open facades', value: String(targets.openFacades) }} scale={1.3} />}
              <PlacePanel selection={selection} />
              {!finished && <FloorButtons current={currentView} onChange={chooseView} />}
            </>
          )}
        </div>
      )}
      <Interlude step={shown} />
      {awaiting && step !== 'reveal' && <WaitingBar arriving={held} />}
      <Notices placing={placing} />
      <WaitingScreen />
      <HandReminder active={live} />
      <HandIntro />
      <ParticleLayer />
      {glitchPlace && <GlitchLines place={glitchPlace} />}
      <PresenceTile />
      <HandInput />
      <LoadingScreen />
      {PERF && <PerfMeter />}
    </main>
  )
}
