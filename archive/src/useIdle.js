// True once nobody has touched, scrolled, moved the mouse or pressed a key for
// `ms`; false again the moment someone does. T (the QR code) doesn't count:
// showing the code shouldn't stop what's on the big screen.

import { useEffect, useState } from 'react'

const EVENTS = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']

export function useIdle(ms) {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), ms)
    const wake = (e) => {
      if (e.type === 'keydown' && e.key?.toLowerCase() === 't') return
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), ms)
    }
    for (const type of EVENTS) window.addEventListener(type, wake, { passive: true })
    return () => {
      clearTimeout(timer)
      for (const type of EVENTS) window.removeEventListener(type, wake)
    }
  }, [ms])
  return idle
}
