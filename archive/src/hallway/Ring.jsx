import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FOOTPRINT } from '../house/config/room'
import { pulse } from './pulse'

const TAU = Math.PI * 2
const Y = -0.03
const WHITE = new THREE.Color('#ffffff')
const BLUE = new THREE.Color('#9ec5ff')

function build() {
  const R = (Math.max(FOOTPRINT.width, FOOTPRINT.depth) / 2) * 1.25
  const points = []
  const add = (radius, angle, blue = Math.random() < 0.3) => points.push({ radius, angle, blue })
  for (const [f, density] of [[0.46, 14], [0.6, 10], [0.84, 10], [0.97, 22], [1.03, 16]]) {
    const n = Math.round(TAU * R * f * density)
    for (let i = 0; i < n; i++) add(R * f + (Math.random() - 0.5) * 0.04, (i / n) * TAU + Math.random() * 0.002)
  }
  for (let i = 0; i < 9000; i++) {
    const angle = Math.random() * TAU
    const f = 0.62 + Math.random() * 0.33
    if (Math.random() > 0.45 + 0.55 * Math.sin(angle * 9 + f * 14) ** 2) continue
    add(R * f, angle)
  }
  for (let s = 0; s < 24; s++) {
    const angle = (s / 24) * TAU
    for (let i = 0; i < 70; i++) add(R * (0.46 + (0.51 * i) / 70), angle + (Math.random() - 0.5) * 0.004)
  }
  for (let s = 0; s < 180; s++) {
    const angle = (s / 180) * TAU
    const long = s % 5 === 0
    for (let i = 0; i < (long ? 8 : 4); i++) add(R * (1.03 + (i / 8) * (long ? 0.07 : 0.035)), angle, false)
  }
  const position = new Float32Array(points.length * 3)
  const color = new Float32Array(points.length * 3)
  points.forEach((p, i) => {
    position.set([Math.cos(p.angle) * p.radius, Y, Math.sin(p.angle) * p.radius], i * 3)
    const c = p.blue ? BLUE : WHITE
    const dim = 0.55 + Math.random() * 0.45
    color.set([c.r * dim, c.g * dim, c.b * dim], i * 3)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  return geometry
}

const NO_HIT = () => null

export function Ring() {
  const geometry = useMemo(() => build(), [])
  const turn = useRef()
  const dots = useRef()
  useFrame((_, delta) => {
    turn.current.rotation.y += delta * 0.05
    turn.current.scale.setScalar(1 + 0.35 * pulse.value)
    dots.current.size = 2.6 + 2.4 * pulse.value
  })
  return (
    <group ref={turn} position={[FOOTPRINT.centre[0], 0, FOOTPRINT.centre[1]]}>
      <points geometry={geometry} raycast={NO_HIT} frustumCulled={false}>
        <pointsMaterial ref={dots} size={2.6} sizeAttenuation={false} vertexColors transparent opacity={0.9} depthWrite={false} fog={false} />
      </points>
    </group>
  )
}
