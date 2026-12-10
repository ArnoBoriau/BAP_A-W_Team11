// The distance CameraRig last framed (the overview, a storey, a room). The hand
// zoom (HandControls) zooms in and out from it: at the home hand size the
// camera stands exactly there. `n` counts the framings.

import * as THREE from 'three'
import { OUTSIDE } from '../config/room'

export const framing = { distance: null, n: 0 }

export const MIN_DISTANCE = 4
export const MAX_DISTANCE = 48

// How far the point the camera looks at may go past the house (metres), by
// panning or by zooming to the cursor.
const MARGIN = 3
export const BOUNDS = new THREE.Box3(
  new THREE.Vector3(OUTSIDE.x[0] - MARGIN, 0, OUTSIDE.z[0] - MARGIN),
  new THREE.Vector3(OUTSIDE.x[1] + MARGIN, OUTSIDE.eyeY + 8, OUTSIDE.z[1] + MARGIN),
)
