// The idle reminder: someone is playing, but for a long while they haven't
// pinched, dragged or grabbed anything. Maybe they missed the gesture intro,
// or didn't get it the first time. A small card in the bottom-left corner
// plays the intro's hand movements once more (handMotion.js), then goes.
//
// A hand in view doesn't count as doing something: standing there with your
// hand up but not pinching is exactly when the reminder helps. Only a new
// pinch or fist counts (a tap starts with a pinch too), and for testing with
// the mouse, a click or the wheel.
//
// The wait starts again with every new turn, after each reminder, and
// whenever the game doesn't take input (waiting, the meeting, an interlude).
// Doing something while it plays hides it at once.
//
// ?idle=10 in the URL: wait 10 seconds instead, to test it.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGame } from '../state/store'
import { handInput, onHandEvent } from '../hands/handTracker'
import { STEPS, addSteps, handDrawer, restPose } from './handMotion'

const IDLE_TEST = Number(new URLSearchParams(location.search).get('idle'))
const IDLE_MS = IDLE_TEST > 0 ? IDLE_TEST * 1000 : 15000 // no gesture this long: the reminder

export function HandReminder({ active }) {
  const game = useGame((s) => s.game)
  const [showing, setShowing] = useState(false)
  // Bumped by every interaction, to restart the wait.
  const [activity, setActivity] = useState(0)

  // Any new pinch or fist, or a click: they're doing something.
  useEffect(() => {
    let gesture = handInput.gesture.id
    const acted = () => {
      setShowing(false)
      setActivity((n) => n + 1)
    }
    const off = onHandEvent((type) => {
      if (type !== 'frame' || handInput.gesture.id === gesture) return
      gesture = handInput.gesture.id
      acted()
    })
    window.addEventListener('pointerdown', acted)
    window.addEventListener('wheel', acted, { passive: true })
    return () => {
      off()
      window.removeEventListener('pointerdown', acted)
      window.removeEventListener('wheel', acted)
    }
  }, [])

  // The wait. Restarts on activity, a new turn, or the reminder ending.
  useEffect(() => {
    if (!active || showing) return
    const timer = setTimeout(() => setShowing(true), IDLE_MS)
    return () => clearTimeout(timer)
  }, [active, showing, activity, game.round, game.phase])

  if (!active || !showing) return null
  return <Card onDone={() => setShowing(false)} />
}

function Card({ onDone }) {
  const root = useRef(null)
  const canvas = useRef(null)
  const finish = useRef(onDone)
  useEffect(() => {
    finish.current = onDone
  })

  useLayoutEffect(() => {
    const pose = { ...restPose(), live: 0, focus: STEPS[1].id } // not your own hand: it's the reminder, starting at "Pinch to select"
    const draw = handDrawer(() => canvas.current, pose)
    const ctx = gsap.context((self) => {
      const titles = self.selector('.hand-reminder__title')
      const tl = gsap.timeline({ onComplete: () => finish.current() })
      tl.from(root.current, { opacity: 0, y: 24, duration: 0.5, ease: 'power2.out' })
      addSteps(tl, titles, pose, [], false, null, 1)
      tl.to(root.current, { opacity: 0, y: 24, duration: 0.5, ease: 'power1.in' }, '-=0.1')
    }, root)
    gsap.ticker.add(draw)
    return () => {
      gsap.ticker.remove(draw)
      ctx.revert()
    }
  }, [])

  return (
    <aside ref={root} className="hand-reminder" role="status">
      <span className="hand-reminder__eyebrow">Try this</span>
      <canvas ref={canvas} className="hand-reminder__hand" aria-hidden="true" />
      <div className="hand-reminder__titles">
        {STEPS.map((step) => (
          <h2 key={step.id} className="hand-reminder__title">
            {step.title}
          </h2>
        ))}
      </div>
    </aside>
  )
}
