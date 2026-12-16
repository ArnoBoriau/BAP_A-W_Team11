import { useEffect, useRef, useState } from 'react'

export const ARRIVAL_HOLD_MS = 3000

export function useArrivalHold(visible, arrived, turn) {
  const since = useRef(null)
  const [released, setReleased] = useState(null)

  useEffect(() => {
    if (visible && since.current === null) since.current = performance.now()
  }, [visible])

  useEffect(() => {
    if (!arrived) return
    const left = since.current === null ? 0 : since.current + ARRIVAL_HOLD_MS - performance.now()
    const timer = setTimeout(() => {
      since.current = null
      setReleased(turn)
    }, Math.max(0, left))
    return () => clearTimeout(timer)
  }, [arrived, turn])

  return arrived && released !== turn
}
