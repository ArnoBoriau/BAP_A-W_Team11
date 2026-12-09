// The house's shadows and mirror reflections are redrawn only when they can
// have changed. The light and the house stand still, so redrawing the 4096 px
// shadow map every frame (a whole extra pass over the house) was wasted work,
// and so was a mirror's six-sided capture.
//
//   markShadows()   the house changed (Room.jsx: the model arrived, a material
//                   went on, another storey is in focus): redraw at the next frame
//   markMoving()    walls are folding (Surface.jsx, Scenery.jsx), every frame
//                   while the camera turns: redraw at most MOVING_MS apart (half
//                   the work, and no visible steps), and once more when they stop
//
// Both also bump `houseChanges.version`, which tells the mirrors
// (MirrorProbe.jsx) their reflection is out of date.
//
// <ShadowsOnDemand /> goes in the Canvas (RoomScene.jsx).

/* eslint-disable react-hooks/immutability -- the renderer is a three.js object,
   its shadow map switched to on-demand in place on purpose */

import { useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

const MOVING_MS = 1000 / 30 // shadows of folding walls: 30 times a second

let renderer = null
let moving = false // walls folded since the shadows were last drawn
let drawnAt = 0

export const houseChanges = { version: 0 }

export function markShadows() {
  houseChanges.version++
  if (renderer) renderer.shadowMap.needsUpdate = true
}

export function markMoving() {
  houseChanges.version++
  moving = true
}

// The fold of a wall eases towards its target: anything bigger than this is still moving.
export const MOVED = 1e-4

export function ShadowsOnDemand() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    renderer = gl
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.autoUpdate = true
      if (renderer === gl) renderer = null
    }
  }, [gl])

  // Folding walls: redraw now and then; the last fold is drawn too, since
  // `moving` stays set until a redraw takes it.
  useFrame(() => {
    if (!moving) return
    const now = performance.now()
    if (now - drawnAt < MOVING_MS) return
    gl.shadowMap.needsUpdate = true
    drawnAt = now
    moving = false
  })
  return null
}
