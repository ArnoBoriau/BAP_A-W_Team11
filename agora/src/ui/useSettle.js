import { useEffect, useState } from 'react'

export const SETTLE_MS = 2600

export function useSettle(key) {
  const [done, setDone] = useState(null)
  useEffect(() => {
    if (key === null) return
    const timer = setTimeout(() => setDone(key), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [key])
  return key !== null && done !== key
}
