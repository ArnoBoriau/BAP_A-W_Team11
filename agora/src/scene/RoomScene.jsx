// Canvas, lighting and staging (from tests/room-changer).
// Only the placer sees the house (the giver gets the full-screen material
// picker). The placer's screen passes in what to show: the house (finishes +
// glass) with the received material previewed on the selected surface, and which
// surfaces can be clicked (the ones in this turn's room that material fits).

import { Suspense, useEffect, useLayoutEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { FOOTPRINT, SURFACES, SURFACES_BY_ID } from '../config/room'
import { Room } from './Room'
import { RevealAnchor } from './RevealAnchor'
import { Readout } from './Readout'
import { reveal } from './reveal'
import { revealRoom } from './revealRoom'
import { CameraRig } from './CameraRig'
import { HandControls } from './HandControls'
import { ShadowsOnDemand } from './shadows'
import { ParticleRing } from './ParticleRing'
import { PIXEL_RATIO } from '../pixelRatio'

// The A@W black box: the house is a model standing in a dark room.
const BACKGROUND = '#0e1111'
const SHADOW_REACH = Math.max(FOOTPRINT.width, FOOTPRINT.depth) / 2 + 4 // metres around the centre

// Sharpness (device pixel ratio): PIXEL_RATIO (1, no retina), fixed: changing
// it resizes the canvas, a hitch each time. ?dpr=2 in the URL to try another
// one on the real setup.
const DPR_PARAM = Number(new URLSearchParams(location.search).get('dpr'))
const DPR = DPR_PARAM > 0 ? DPR_PARAM : PIXEL_RATIO
const IDLE_MS = 500 // behind the waiting screen: a frame now and then keeps the house warm

// sidePanel: the room is centred in the space next to the player's side panel
// (off for dev mode, which has no panel).
// view: { id, n } chosen with the floor buttons (config/room.js VIEWS), or null to follow focusId.
// active: false = not shown at all (the giver's turn): no frames. idle: hidden
// behind the waiting screen: a frame every IDLE_MS, so the model, textures and
// shaders are ready when it opens, without the cost of 60 frames a second.
export function RoomScene({ config, glazing, selectedId, focusId, view = null, onSelect, canSelect, hint = false, active = true, idle = false, sidePanel = true, anchors = [], snap = false, transparent = false, settleKey = null, settling = false }) {
  return (
    <Canvas
      frameloop={!active ? 'never' : idle ? 'demand' : 'always'}
      shadows="soft"
      dpr={DPR}
      camera={{ position: [14, 12.5, 17], fov: 35 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        // Glass: what you see through it is the house rendered once more,
        // every frame. At half the resolution it costs a quarter, and
        // through frosted, tinted glass the difference doesn't show.
        gl.transmissionResolutionScale = 0.5
      }}
    >
      <ShadowsOnDemand />
      {active && idle && <Idle />}
      {!transparent && <color attach="background" args={[BACKGROUND]} />}
      <fog attach="fog" args={[BACKGROUND, 40, 70]} />

      <Lighting />
      <Ground />
      <ParticleRing />

      {/* The model loads from public/models: the stage shows until it's there. */}
      <Suspense fallback={null}>
        <Room
          surfaces={SURFACES}
          config={config}
          glazing={glazing}
          selectedId={snap && SURFACES_BY_ID[selectedId]?.kind === 'window' ? null : selectedId}
          onSelect={onSelect}
          canSelect={canSelect}
          hint={hint}
          focusRoomId={view?.id ?? (snap ? revealRoom(SURFACES_BY_ID[focusId]) : SURFACES_BY_ID[focusId]?.roomId)}
        />
      </Suspense>

      <RevealWalls id={snap ? focusId : null} />
      <CameraRig surfaces={SURFACES} selectedId={focusId} view={view} snap={snap} settleKey={settleKey} settling={settling} />
      {anchors.map((anchor) => (
        <RevealAnchor key={anchor.name} surfaceId={anchor.surfaceId} name={anchor.name} />
      ))}
      <Readout />
      {!settling && <HandControls onSelect={onSelect} />}
      {sidePanel && <PanelOffset />}
    </Canvas>
  )
}

function RevealWalls({ id }) {
  useEffect(() => {
    reveal.id = id
    const target = SURFACES_BY_ID[id]
    const box = target?.box
    reveal.keep = new Set(id ? [id] : [])
    reveal.hang = target?.kind === 'window'
    if (box && target.kind === 'window') {
      for (const s of SURFACES) {
        if (s.kind !== 'wall' || !s.box || s.level !== target.level) continue
        const inside = [0, 1, 2].every((k) => (box.min[k] + box.max[k]) / 2 >= s.box.min[k] - 0.15 && (box.min[k] + box.max[k]) / 2 <= s.box.max[k] + 0.15)
        if (inside) reveal.keep.add(s.id)
      }
    }
    if (box) reveal.point.set((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2)
    reveal.points = []
    if (box && target.kind === 'window') {
      const mid = reveal.point
      reveal.points = [
        new THREE.Vector3(box.min[0], mid.y, box.min[2]),
        new THREE.Vector3(box.max[0], mid.y, box.max[2]),
        new THREE.Vector3(mid.x, box.min[1], mid.z),
        new THREE.Vector3(mid.x, box.max[1], mid.z),
      ]
    }
    return () => {
      reveal.id = null
      reveal.keep = new Set()
      reveal.hang = false
    }
  }, [id])
  return null
}

// Idle (frameloop 'demand'): ask for a frame now and then.
function Idle() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const timer = setInterval(invalidate, IDLE_MS)
    return () => clearInterval(timer)
  }, [invalidate])
  return null
}

// Shift the projection so the room is centred in the free space next to the side panel.
const PANEL_SPACE = 22 // panel width + margins, rem (see .panel in index.css)

function PanelOffset() {
  const { camera, size } = useThree()
  useLayoutEffect(() => {
    // The UI scales with the root font size, so the panel's width does too.
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    // Wide: panel on the left. Narrow: panel is a bottom sheet (~half the height).
    const [x, y] = size.width > 640 ? [(-PANEL_SPACE * rem) / 2, 0] : [0, size.height * 0.22]
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height)
  }, [camera, size])
  return null
}

function Lighting() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#3a3a36', 1.2]} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={2.2}
        color="#fffaf2"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
      />
      {/* Studio-style reflections without downloading an HDRI. */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-8, 2, 4]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[8, 2, -4]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer form="ring" color="#fff4e6" intensity={1.5} position={[4, 5, 8]} scale={3} />
      </Environment>
    </>
  )
}

// No base under the house: it stands straight on the particle platform
// (ParticleRing.jsx; Figma "Hallway" 1003:69311). Only its shadow is caught,
// so it doesn't float: an invisible floor that shows nothing but the shadow.
function Ground() {
  return (
    <mesh position={[FOOTPRINT.centre[0], -0.01, FOOTPRINT.centre[1]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[FOOTPRINT.width + 6, FOOTPRINT.depth + 6]} />
      <shadowMaterial transparent opacity={0.32} />
    </mesh>
  )
}
