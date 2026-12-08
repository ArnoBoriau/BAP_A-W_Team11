// A drawn hand for the gesture intro (HandIntro.jsx): the 21 points of the
// hand tracker (MediaPipe's order), in three poses. Units: about one palm
// length, wrist at 0, 0, y up is negative. A right hand, palm to the screen,
// thumb on the right: what you see of your own hand in a mirror.
// Pure data + one function, no React.

// Open hand.
const OPEN = [
  [0, 0], // wrist
  [0.35, -0.15], [0.62, -0.38], [0.82, -0.6], [0.98, -0.8], // thumb
  [0.38, -0.95], [0.45, -1.35], [0.5, -1.62], [0.54, -1.86], // index
  [0.08, -1], [0.1, -1.45], [0.11, -1.75], [0.12, -2], // middle
  [-0.2, -0.95], [-0.26, -1.36], [-0.3, -1.62], [-0.33, -1.84], // ring
  [-0.45, -0.82], [-0.56, -1.12], [-0.63, -1.32], [-0.7, -1.5], // pinky
]

// Pinch: thumb tip and index tip meet; only those two fingers move.
const PINCH = OPEN.map((p) => [...p])
Object.assign(PINCH, {
  3: [0.8, -0.88], 4: [0.7, -1.16],
  6: [0.52, -1.3], 7: [0.64, -1.36], 8: [0.71, -1.2],
})

// Fist: the four fingers curled into the palm, the thumb across them.
const FIST = OPEN.map((p) => [...p])
Object.assign(FIST, {
  2: [0.55, -0.45], 3: [0.45, -0.7], 4: [0.26, -0.8],
  6: [0.42, -1.22], 7: [0.4, -1.05], 8: [0.36, -0.9],
  10: [0.1, -1.28], 11: [0.09, -1.1], 12: [0.08, -0.92],
  14: [-0.22, -1.22], 15: [-0.22, -1.04], 16: [-0.2, -0.88],
  18: [-0.5, -1.05], 19: [-0.48, -0.9], 20: [-0.44, -0.78],
})

// Palm centre of the open hand: the point the hand is placed and scaled by.
const CENTRE = [0, -0.65]

export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

export const FINGERTIPS = [4, 8, 12, 16, 20]

// The hand for `pose` = { pinch, fist, x, y, scale, tilt } (pinch and fist
// 0…1, x and y in palm lengths), as 21 [x, y] in palm lengths around its centre.
export function handPoints({ pinch = 0, fist = 0, x = 0, y = 0, scale = 1, tilt = 0 }) {
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  return OPEN.map(([ox, oy], i) => {
    const px = ox + pinch * (PINCH[i][0] - ox) + fist * (FIST[i][0] - ox) - CENTRE[0]
    const py = oy + pinch * (PINCH[i][1] - oy) + fist * (FIST[i][1] - oy) - CENTRE[1]
    return [x + scale * (px * cos - py * sin), y + scale * (px * sin + py * cos)]
  })
}
