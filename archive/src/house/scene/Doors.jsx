import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createPlasterMaterial } from './plasterMaterial'
import { markMoving } from './shadows'

export const doors = { open: 0 }

const PLASTER = createPlasterMaterial()
const LEAF = /^Door_(?!.*_Frame_)/
const SWING = Math.PI * 0.55
const SLIDE = 0.9

export const isLeaf = (name) => LEAF.test(name)

const doorOf = (name) => name.replace(/_(Leaf|Handle|Hinge_\w+|Slats)$/, '')

// `material`: the plaster that is cut at the floor while the wall slides down.
export function Doors({ pieces, material = PLASTER }) {
  const leaves = useMemo(() => {
    const byDoor = new Map()
    for (const piece of pieces) {
      const key = doorOf(piece.name)
      if (!byDoor.has(key)) byDoor.set(key, [])
      byDoor.get(key).push(piece)
    }
    return [...byDoor].map(([key, list]) => {
      const box = new THREE.Box3()
      for (const { geometry } of list) box.union(geometry.boundingBox)
      const size = box.getSize(new THREE.Vector3())
      const alongX = size.x >= size.z
      const hinge = alongX ? [box.min.x, 0, (box.min.z + box.max.z) / 2] : [(box.min.x + box.max.x) / 2, 0, box.min.z]
      return { key, list, hinge, alongX, length: alongX ? size.x : size.z, sliding: key.includes('Sliding') }
    })
  }, [pieces])

  return leaves.map((leaf) => <Leaf key={leaf.key} leaf={leaf} material={material} />)
}

function Leaf({ leaf, material }) {
  const ref = useRef()
  const shown = useRef(0)
  const { hinge, alongX, length, sliding, list } = leaf
  useFrame(() => {
    const group = ref.current
    if (!group || shown.current === doors.open) return
    shown.current = doors.open
    if (sliding) {
      group.position.set(hinge[0] + (alongX ? doors.open * length * SLIDE : 0), 0, hinge[2] + (alongX ? 0 : doors.open * length * SLIDE))
    } else {
      group.rotation.y = -doors.open * SWING
    }
    markMoving()
  })
  return (
    <group ref={ref} position={hinge}>
      {list.map(({ name, geometry }) => (
        <mesh key={name} geometry={geometry} material={material} position={[-hinge[0], 0, -hinge[2]]} castShadow receiveShadow />
      ))}
    </group>
  )
}
