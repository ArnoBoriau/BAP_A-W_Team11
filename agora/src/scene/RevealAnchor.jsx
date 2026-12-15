import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SURFACES_BY_ID } from '../config/room'

const point = new THREE.Vector3()

export function RevealAnchor({ surfaceId, name }) {
  const { camera, size } = useThree()
  const element = useRef(null)
  useFrame(() => {
    if (!element.current?.isConnected) element.current = document.querySelector(`[data-anchor="${name}"]`)
    const surface = SURFACES_BY_ID[surfaceId]
    if (!element.current || !surface) return
    const { min, max } = surface.box
    camera.updateMatrixWorld()
    point.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2).project(camera)
    const x = (point.x * 0.5 + 0.5) * size.width
    const y = (0.5 - point.y * 0.5) * size.height
    element.current.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
  })
  return null
}
