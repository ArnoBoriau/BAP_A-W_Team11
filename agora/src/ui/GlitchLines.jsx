// The two twitching streaks, cyan and red (Figma: the "Effects" layer, Line 2
// and Line 3, which every screen of the design has): over the whole screen, on
// every screen, under the camera tiles and the cursor. The same ones the
// scanner's glitch is made of (glitch.js), calm: they jump, never glide.

import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { drawGlitch } from './glitch'

export function GlitchLines() {
  const canvas = useRef(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const draw = () => drawGlitch(canvas.current, performance.now() / 1000, 0)
    draw()
    gsap.ticker.add(draw)
    return () => gsap.ticker.remove(draw)
  }, [])
  return <canvas className="glitch-lines" ref={canvas} aria-hidden="true" />
}
