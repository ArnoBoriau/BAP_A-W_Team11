// What you see first takes the click: a part you can't pick (and the
// scenery: stairs, wall tops, doors) still stops the pointer, so the floor you
// look at goes before the storey under it. R3F only hits meshes with
// handlers, so an inert mesh needs these to be in the way.
import * as THREE from 'three'

const stop = (e) => e.stopPropagation()
export const BLOCK = { onClick: stop, onPointerOver: stop }

// A hidden mesh must not be hit (three.js raycasts invisible meshes too).
// Always pass a function: R3F ignores `raycast={undefined}`, so a part shown
// again would keep the no-hit and let clicks through to the storey below.
const NO_HIT = () => null
export const raycastIf = (hittable) => (hittable ? THREE.Mesh.prototype.raycast : NO_HIT)
