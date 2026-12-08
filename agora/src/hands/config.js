// Tunables for hand input. Everything that "feels" wrong is probably fixed here.

// Model + runtime. Both load from the web; for an offline setup, copy
// node_modules/@mediapipe/tasks-vision/wasm and the .task file into /public
// and point these at the local copies (e.g. '/mediapipe/wasm').
export const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export const HANDS = {
  // Part of the camera image that maps to the full screen (0..1, after mirroring).
  // Smaller box = less arm movement needed to reach the screen edges.
  activeArea: { left: 0.2, right: 0.8, top: 0.15, bottom: 0.75 },

  // Pinch = thumb tip close to index tip, relative to hand size.
  // Two thresholds (hysteresis) so a pinch doesn't flicker on and off.
  pinchOn: 0.28,
  pinchOff: 0.42,

  // Fist = all four fingers curled: their tips about as close to the wrist as
  // their knuckles (tip-to-wrist / knuckle-to-wrist, averaged; an open hand is
  // about 2). Two thresholds, like the pinch. A fist wins over a pinch.
  fistOn: 1.25,
  fistOff: 1.45,

  // A pinch that moves less than this (px) is a "tap" (select), more is a drag (orbit).
  tapMaxMove: 20,

  // Keep a pinch or fist still this long (ms) and it taps by itself, no need to
  // open your hand. Lower = quicker clicks, but a slow drag may click first.
  holdToTap: 450,

  // Cursor smoothing (One Euro filter): lower minCutoff = steadier but laggier,
  // higher beta = catches up faster on quick moves.
  minCutoff: 1.6,
  beta: 0.06,

  // Orbit speed: radians per screen height of hand travel.
  orbitSpeed: Math.PI * 1.5,

  // Pan speed: 1 = the house follows the hand cursor exactly (at the point
  // the camera looks at).
  panSpeed: 1,

  // Camera easing (seconds) while the hand drags. The normal glide is 0.35 s,
  // which feels like the room is trailing behind the hand.
  cameraSmoothTime: 0.06,

  // Zoom by hand size: move the hand (or yourself) nearer to the webcam to come
  // closer to the house. Calibrate on the real setup with ?calibrate in the
  // URL: it shows the live hand size. Stand where people should stand, hold
  // up a hand, and put that number in `homeSize`.
  zoom: {
    // Palm size (fraction of the image height) that gives the view the camera
    // framed. About 0.29 at 1 m from a laptop webcam, 0.19 at 1.5 m, 0.14 at 2 m.
    homeSize: 0.2,
    // Where the camera stands at homeSize, times the distance CameraRig framed
    // (the room, storey or whole house): a bit further back than the framing.
    homeDistance: 1.2,
    // How strongly size changes zoom. 1: hand twice as near = house twice as
    // near. Higher = less leaning needed.
    gain: 1.5,
    // Size change (as a ratio, 0.15 = 15 %) around homeSize that does nothing,
    // so the spot is steady and wobbles don't breathe the camera.
    deadZone: 0.15,
    // Smoothing of the size (One Euro, like the cursor). It's noisier than the
    // cursor, so steadier.
    sizeSmoothing: { minCutoff: 0.6, beta: 4 },
    // The zoom starts when the hand asks for this much more or less (as a ratio)
    // and stops when it's this close, so a still hand keeps a still view.
    start: 0.04,
    stop: 0.005,
    // Camera easing (seconds) towards the zoom the hand asks for.
    smoothTime: 0.4,
  },
}
