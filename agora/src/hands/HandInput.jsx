// DOM side of hand input: starts the camera, draws the hand cursor and lets a
// pinch (or a fist held still) "press" any regular <button> on the page. The 3D side (orbit, picking
// a part of the house) lives in scene/HandControls.jsx.
// The camera image is never shown: only the cursor answers the hand. Your
// hand itself shows on your figure in the call tile (ui/PresenceTile.jsx).
// With ?calibrate in the URL it also shows the hand size, to set
// HANDS.zoom.homeSize on the real setup (hands/config.js).

import { useEffect, useRef, useState } from 'react'
import { HANDS } from './config'
import { handInput, onHandEvent, startHandTracking } from './handTracker'
import { useGame } from '../state/store'

const CALIBRATE = new URLSearchParams(location.search).has('calibrate')

export function HandInput() {
  const cursorRef = useRef()
  const calibrateRef = useRef()
  const [status, setStatus] = useState(handInput.status)
  const [present, setPresent] = useState(false)
  // No cursor while the waiting screen and the meeting are up: the hand only
  // starts to answer once the gesture intro begins.
  const early = useGame((s) => !s.together || !!s.brief)

  useEffect(() => startHandTracking(), [])

  useEffect(() => {
    let hovered = null

    const setHovered = (button) => {
      if (hovered === button) return
      hovered?.removeAttribute('data-hand-hover')
      hovered?.removeAttribute('data-hand-press')
      hovered = button
      hovered?.setAttribute('data-hand-hover', '')
    }

    const off = onHandEvent((type, detail) => {
      if (type === 'status') setStatus(handInput.status)

      if (type === 'tap') buttonAt(detail.x, detail.y)?.click()

      if (type === 'frame' || type === 'status') {
        setPresent(handInput.present) // React bails out when unchanged
        const { x, y } = handInput.cursor
        const cursor = cursorRef.current
        if (!cursor) return // unmounting
        cursor.style.transform = `translate(${x}px, ${y}px)`
        const closed = handInput.pinching || handInput.fist
        cursor.dataset.pinching = closed

        setHovered(handInput.present ? buttonAt(x, y) : null)
        hovered?.toggleAttribute('data-hand-press', closed)

        if (calibrateRef.current) calibrateRef.current.textContent = calibration()
      }
    })

    return () => {
      off()
      setHovered(null)
    }
  }, [])

  const message = status === 'error' ? `${handInput.error} · mouse still works` : status === 'loading' && 'Getting ready…'

  return (
    <>
      <div ref={cursorRef} className="hand-cursor" hidden={!present || early} aria-hidden="true" />
      {message && <p className="hand-status">{message}</p>}
      {CALIBRATE && <p ref={calibrateRef} className="hand-status hand-status--calibrate" />}
    </>
  )
}

// Live hand size vs. home: 'size 0.214 · home (0.200)'.
function calibration() {
  if (!handInput.present) return 'no hand'
  const { homeSize, deadZone } = HANDS.zoom
  const ratio = handInput.size / homeSize
  const where = ratio > 1 + deadZone ? 'nearer' : ratio < 1 / (1 + deadZone) ? 'further' : 'home'
  return `size ${handInput.size.toFixed(3)} · ${where} (${homeSize})`
}

// The button under the cursor, as the mouse would find it (inert parts of the
// page don't count: the waiting screen, a panel during an interlude).
function buttonAt(x, y) {
  const button = document.elementFromPoint(x, y)?.closest('button:not(:disabled)')
  return button && !button.closest('[inert]') ? button : null
}
