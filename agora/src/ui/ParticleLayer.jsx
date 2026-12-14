// The canvas of the start's particles (introParticles.js): over the waiting
// screen and the intro, under the camera tiles. Mounted once per player
// screen; the stages are played from WaitingScreen.jsx and HandIntro.jsx.

import { useLayoutEffect, useRef } from 'react'
import { attachParticles } from './introParticles'

export function ParticleLayer() {
  const canvas = useRef(null)
  useLayoutEffect(() => attachParticles(canvas.current), [])
  return <canvas ref={canvas} className="particle-layer" aria-hidden="true" />
}
