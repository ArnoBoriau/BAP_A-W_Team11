// Put next to a house in its <Suspense>: once the house is really on screen,
// the loading screen goes away.

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { opened } from '../loading'

const FRAMES = 3 // the first ones are slow: the browser prepares the materials

export function Opened() {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === FRAMES) opened()
  })
  return null
}
