import * as THREE from 'three'

export const reveal = {
  id: null,
  keep: new Set(),
  hang: false,
  point: new THREE.Vector3(),
  points: [],
  ray: new THREE.Ray(),
  direction: new THREE.Vector3(),
  hit: new THREE.Vector3(),
}
