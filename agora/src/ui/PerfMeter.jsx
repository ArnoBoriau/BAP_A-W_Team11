// ?perf in a player's URL: a small readout, top left, to find out what makes
// the screen feel slow on the real setup instead of guessing:
//
//   screen   frames a second of the page, and its slowest frame in the last
//            second (a slow frame is a stutter, even when the average is fine)
//   hands    frames a second the hand tracker gets through, and how long one
//            takes it (hands/handTracker.js)
//   dpr      the 3D house's sharpness (scene/RoomScene.jsx; try ?dpr=1 or 2)
//
// Updated twice a second, outside React.

import { useEffect, useRef } from 'react'
import { handInput } from '../hands/handTracker'

export function PerfMeter() {
  const ref = useRef(null)

  useEffect(() => {
    let raf
    let frames = 0
    let worst = 0
    let last = performance.now()
    let since = last
    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      frames++
      worst = Math.max(worst, now - last)
      last = now
      if (now - since < 500) return
      const fps = (frames * 1000) / (now - since)
      const canvas = document.querySelector('.viewport canvas')
      const sharpness = canvas ? (canvas.width / canvas.clientWidth).toFixed(2) : '–'
      const { fps: handFps, inferenceMs } = handInput.stats
      if (ref.current) {
        ref.current.textContent =
          `screen ${fps.toFixed(0)} fps · slowest ${worst.toFixed(0)} ms\n` +
          `hands ${handInput.status === 'ready' ? `${handFps.toFixed(0)} fps · ${inferenceMs.toFixed(1)} ms` : handInput.status}\n` +
          `dpr ${sharpness}`
      }
      frames = 0
      worst = 0
      since = now
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  return <pre ref={ref} className="perf" aria-hidden="true" />
}
