import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SURFACES_BY_ID } from '../config/room'

const point = new THREE.Vector3()

export function RevealAnchor({ surfaceId, target }) {
  const { camera, size } = useThree()
  useFrame(() => {
    const element = target.current
    const surface = SURFACES_BY_ID[surfaceId]
    if (!element || !surface) return
    const { min, max } = surface.box
    point.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2).project(camera)
    element.style.setProperty('--x', `${(point.x * 0.5 + 0.5) * size.width}px`)
    element.style.setProperty('--y', `${(0.5 - point.y * 0.5) * size.height}px`)
  })
  return null
}
