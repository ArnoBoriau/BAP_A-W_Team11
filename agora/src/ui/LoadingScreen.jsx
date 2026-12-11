// While the screen gets ready (the camera, ml5's body tracking, the hand
// tracker, the house model): the app's black background, the logo, and the
// meeting's thin bar (Figma 731:16253) filling in light blue, "Loading" and
// the three dots under it.
// None of these say how far along they are, so each step is a share of the
// bar, and the fill creeps on inside the step it's in so it never looks stuck.
// Once everything is in, the bar fills up and the screen fades away.

import { useEffect, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { handInput } from '../hands/handTracker'
import { loading } from '../state/loading'

const HANDS_GRACE_MS = 4000 // hand tracking that never starts doesn't hold things up
const DONE_HOLD_MS = 350 // the full bar stays a moment before fading

// How far along, 0…1, and whether it's all in.
function measure(since) {
  const body = { idle: 0, starting: 0.15, loading: 0.4 }[loading.body] ?? 1
  const handsOff = handInput.status === 'off' && performance.now() - since > HANDS_GRACE_MS
  const hands = handsOff || handInput.status === 'ready' || handInput.status === 'error' ? 1 : handInput.status === 'loading' ? 0.3 : 0
  const house = useProgress.getState()
  const model = house.active ? house.progress / 100 : house.loaded > 0 || house.total === 0 ? 1 : 0
  return { done: body === 1 && hands === 1 && model === 1, value: 0.45 * body + 0.3 * hands + 0.25 * model }
}

export function LoadingScreen() {
  const [state, setState] = useState('loading') // loading → leaving → gone
  const fill = useRef(null)

  useEffect(() => {
    const since = performance.now()
    let shown = 0
    let doneAt = 0
    let raf
    const loop = (now) => {
      const { done, value } = measure(since)
      // Ease towards where we are, and creep a little past it while we wait.
      const target = done ? 1 : Math.min(0.95, value + 0.08)
      shown += (target - shown) * (done ? 0.12 : 0.03)
      fill.current?.style.setProperty('--progress', shown.toFixed(4))
      if (done && shown > 0.995) {
        doneAt ||= now
        if (now - doneAt > DONE_HOLD_MS) return setState('leaving')
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  if (state === 'gone') return null
  return (
    <div className="loading" data-leaving={state === 'leaving'} onTransitionEnd={() => state === 'leaving' && setState('gone')} role="status">
      <p className="pick__logo" aria-hidden="true">
        agora<span>.</span>
      </p>
      <div className="loading__bar" ref={fill}>
        <span />
      </div>
      <p className="loading__label">
        Loading
        <span className="loading__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </p>
    </div>
  )
}
