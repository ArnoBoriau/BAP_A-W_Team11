// DOM side of hand input: starts the camera, draws the hand cursor and lets a
// pinch "press" any regular <button> on the page. The 3D side (orbit, picking
// a part of the house) lives in scene/HandControls.jsx.
// The camera image is never shown: only the cursor answers the hand. Your
// hand itself shows on your figure in the call tile (ui/PresenceTile.jsx).

import { useEffect, useRef, useState } from 'react'
import { handInput, onHandEvent, startHandTracking } from './handTracker'

export function HandInput() {
  const cursorRef = useRef()
  const [status, setStatus] = useState(handInput.status)
  const [present, setPresent] = useState(false)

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
        cursor.dataset.pinching = handInput.pinching

        setHovered(handInput.present ? buttonAt(x, y) : null)
        hovered?.toggleAttribute('data-hand-press', handInput.pinching)
      }
    })

    return () => {
      off()
      setHovered(null)
    }
  }, [])

  const message = status === 'error' ? `${handInput.error} · mouse still works` : status === 'loading' && 'Starting hand tracking…'

  return (
    <>
      <div ref={cursorRef} className="hand-cursor" hidden={!present} aria-hidden="true" />
      {message && <p className="hand-status">{message}</p>}
    </>
  )
}

// The button under the cursor, as the mouse would find it (inert parts of the
// page don't count: the waiting screen, a panel during an interlude).
function buttonAt(x, y) {
  const button = document.elementFromPoint(x, y)?.closest('button:not(:disabled)')
  return button && !button.closest('[inert]') ? button : null
}
