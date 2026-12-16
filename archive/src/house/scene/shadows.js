// The house's shadows and mirror reflections are redrawn only when they can
// have changed. The light and the house stand still, so redrawing the 4096 px
// shadow map every frame (a whole extra pass over the house) was wasted work,
// and so was a mirror's six-sided capture.
//
//   markShadows()   the house changed (Room.jsx: the model arrived, a material
//                   went on, another storey is in focus): redraw at the next frame
//   markMoving()    walls are folding (Surface.jsx, Scenery.jsx): redraw at the
//                   next frame, so the shadows keep up with the walls (drawn only
//                   30 times a second they moved in visible steps)
//
// Both also bump `houseChanges.version`, which tells the mirrors
// (MirrorProbe.jsx) their reflection is out of date.
//
// <ShadowsOnDemand /> goes in the Canvas (RoomScene.jsx).

/* eslint-disable react-hooks/immutability -- the renderer is a three.js object,
   its shadow map switched to on-demand in place on purpose */

import { useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

let renderer = null
let moving = false // walls folded since the shadows were last drawn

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

  // Folding walls: redraw every frame they move, the last fold included.
  useFrame(() => {
    if (!moving) return
    gl.shadowMap.needsUpdate = true
    moving = false
  })
  return null
}
