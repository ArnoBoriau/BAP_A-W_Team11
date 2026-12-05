// Camera framing, shared by the rig (limits), the canvas (start position) and
// the hand zoom (home distance).

export const TARGET = [0, 0.9, 0]
export const START_POSITION = [8.5, 7.5, 10.5]
// Distance of the start view: what the hand zoom returns to at its home size.
export const HOME_DISTANCE = Math.hypot(...START_POSITION.map((v, i) => v - TARGET[i]))
export const MIN_DISTANCE = 5
export const MAX_DISTANCE = 18
