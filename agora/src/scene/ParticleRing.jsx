// The ring under the house (Figma, BAP - Design, "Interface game" 899:12453
// and the last transition still 901:13255): a wide, flat disc of particles round
// the plinth, the same square pixels in white and light blue as the particles
// screens. Rings, a thick textured band, spokes and ticks on its edge.
//
// It's made of the start's particles (the designers' note: "de 3D cirkel moet
// binnenkomen van onder naar boven aan de hand van de particles"): they sink to
// the bottom of the screen, rise into the ring's shape on the screen
// (ringProjector in ring.js), and the ring fades in where they are while they
// fade out (ui/HandIntro.jsx). Then it turns, very slowly.
//
// When: the store's `ringAt` (performance.now() when it starts to fade in), or
// null: not shown yet. Read every frame, so it needs no re-render, and keeps
// time while the scene isn't drawn (the giver's turn).

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { FOOTPRINT } from '../config/room'
import { useGame } from '../state/store'
import { FADE_S, TURN, geometry, view } from './ring'

const NO_HIT = () => null // never in the way of picking a part

export function ParticleRing() {
  const group = useRef()
  const material = useRef()

  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    view.camera = state.camera
    view.canvas = state.gl.domElement
    view.group = g
    const { ringAt, playing } = useGame.getState()
    // Not asked for, but the game is on (someone skipped the intro): it stands.
    const since = ringAt === null ? (playing ? Infinity : -1) : (performance.now() - ringAt) / 1000
    const t = since < 0 ? 0 : Math.min(1, since / FADE_S)
    g.visible = t > 0
    g.rotation.y += delta * TURN
    material.current.opacity = t * 0.9
  })

  return (
    <group ref={group} position={[FOOTPRINT.centre[0], 0, FOOTPRINT.centre[1]]}>
      <points geometry={geometry} raycast={NO_HIT} frustumCulled={false}>
        <pointsMaterial ref={material} size={2.6} sizeAttenuation={false} vertexColors transparent opacity={0} depthWrite={false} fog={false} />
      </points>
    </group>
  )
}
