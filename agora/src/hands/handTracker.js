// Webcam → hand landmarks → one gesture state that the rest of the app reads.
// Ported from tests/room-orbiter, cut down to ONE hand for now.
// Plain JS (no React, no Three.js).
//
// Gestures:
//   hand in view       move the cursor
//   pinch + release    tap: press the button / select the part under the cursor
//   pinch or fist, held still  the same tap, without opening your hand
//   pinch + drag       orbit the camera
//   fist + move        pan the camera (grab the house and move it)
//   hand nearer/further  zoom: the bigger the hand looks to the webcam, the
//                        closer the camera (see `handSize`, HANDS.zoom)
//
// Zoom is absolute, not relative: one hand size ("home") gives the view the
// camera framed (CameraRig), nearer zooms in, further zooms out. So the view
// itself tells people where to stand. Tested in tests/room-orbiter-scroll.
//
// Both windows on one Mac share the webcam, so only the focused window reacts
// to the hand (see `update`).

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { HANDS, MODEL_URL, WASM_URL } from './config'

// MediaPipe landmark indices
const WRIST = 0
const THUMB_TIP = 4
const INDEX_MCP = 5
const INDEX_TIP = 8
const MIDDLE_MCP = 9
const PINKY_MCP = 17
const FINGERS = [
  [INDEX_TIP, INDEX_MCP],
  [12, MIDDLE_MCP],
  [16, 13],
  [20, PINKY_MCP],
]

export const handInput = {
  status: 'off', // off | loading | ready | error
  error: null,
  present: false, // is a hand in view (and this window focused)
  cursor: { x: 0, y: 0 }, // viewport px
  pinching: false,
  fist: false,
  hand: null, // raw landmarks (mirrored, 0..1)
  // Smoothed palm size, as a fraction of the camera image height (0 = no hand).
  // Bigger = the hand is nearer to the webcam.
  size: 0,
  stats: { fps: 0, inferenceMs: 0 },
  // Current gesture: none | pinch (may become a tap) | drag | grab (a fist). Readers compare
  // `id` to notice a new gesture starting.
  gesture: { id: 0, kind: 'none', start: { x: 0, y: 0 }, startedAt: 0 },
}

const listeners = new Set()
// Events: 'status', 'tap' ({x, y}), 'frame'
export function onHandEvent(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit(type, detail) {
  for (const fn of listeners) fn(type, detail)
}

function setStatus(status, error = null) {
  handInput.status = status
  handInput.error = error
  emit('status')
}

// --- tracker lifecycle -----------------------------------------------------

// The model is heavy: load it once per window (React StrictMode mounts twice).
let landmarkerPromise = null
function loadLandmarker() {
  landmarkerPromise ??= FilesetResolver.forVisionTasks(WASM_URL).then((fileset) =>
    createLandmarker(fileset, 'GPU').catch(() => createLandmarker(fileset, 'CPU')),
  )
  landmarkerPromise.catch(() => (landmarkerPromise = null))
  return landmarkerPromise
}

// Starts the camera + model. Returns `stop`, safe to call at any time (also mid-load).
export function startHandTracking() {
  let stopped = false
  let stream = null
  let cancelFrame = () => {}
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true

  const stop = () => {
    if (stopped) return
    stopped = true
    cancelFrame()
    stream?.getTracks().forEach((t) => t.stop())
    video.srcObject = null
    lose()
    setStatus('off')
  }

  const run = async () => {
    setStatus('loading')
    stream = await navigator.mediaDevices.getUserMedia({
      // Higher frame rate = less time between your hand moving and the frame that shows it.
      video: { width: 640, height: 480, frameRate: { ideal: 60 }, facingMode: 'user' },
      audio: false,
    })
    if (stopped) return stream.getTracks().forEach((t) => t.stop())
    video.srcObject = stream
    await video.play()

    const landmarker = await loadLandmarker()
    if (stopped) return
    setStatus('ready')

    let lastTime = -1
    const process = () => {
      const t0 = performance.now()
      // VIDEO mode needs increasing timestamps (shared model across mounts).
      const time = Math.max(t0, lastTime + 1)
      lastTime = time
      const result = landmarker.detectForVideo(video, time)
      const t1 = performance.now()
      update(result, video.videoWidth / video.videoHeight)
      updateStats(t0, t1 - t0)
      emit('frame')
    }

    // Run as soon as the camera delivers a new frame, instead of waiting for
    // the next animation frame (saves up to one screen refresh).
    if ('requestVideoFrameCallback' in video) {
      let handle = 0
      const onFrame = () => {
        handle = video.requestVideoFrameCallback(onFrame)
        process()
      }
      handle = video.requestVideoFrameCallback(onFrame)
      cancelFrame = () => video.cancelVideoFrameCallback(handle)
    } else {
      let raf = 0
      let lastVideoTime = -1
      const loop = () => {
        raf = requestAnimationFrame(loop)
        if (video.currentTime === lastVideoTime) return
        lastVideoTime = video.currentTime
        process()
      }
      loop()
      cancelFrame = () => cancelAnimationFrame(raf)
    }
  }

  run().catch((err) => {
    if (stopped) return
    console.error(err)
    stream?.getTracks().forEach((t) => t.stop())
    setStatus('error', describeError(err))
  })

  return stop
}

function createLandmarker(fileset, delegate) {
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
  })
}

function describeError(err) {
  if (err?.name === 'NotAllowedError') return 'Camera access was blocked'
  if (err?.name === 'NotFoundError') return 'No camera found'
  return 'Hand tracking could not start'
}

let lastFrameAt = 0
function updateStats(now, inferenceMs) {
  const s = handInput.stats
  const dt = lastFrameAt ? now - lastFrameAt : 0
  lastFrameAt = now
  if (dt > 0) s.fps += (1000 / dt - s.fps) * 0.1
  s.inferenceMs += (inferenceMs - s.inferenceMs) * 0.1
}

// --- per-frame interpretation ---------------------------------------------

const filterX = oneEuro()
const filterY = oneEuro()
const filterSize = oneEuro(() => HANDS.zoom.sizeSmoothing)
let pinched = false
let fist = false
// After a fist, a pinch only counts once thumb and index have come apart:
// opening a fist passes through a pinch, and that's no tap.
let pinchLocked = false
// One tap per time you close your hand: once it tapped or dragged, it can't tap
// until it has been open again. Survives losing the hand for a frame.
let spent = false

// No hand (or not our window): drop everything, a half-done pinch is not a tap.
function lose() {
  handInput.present = false
  handInput.pinching = false
  handInput.fist = false
  handInput.hand = null
  handInput.size = 0
  pinched = false
  fist = false
  pinchLocked = false
  filterX.reset()
  filterY.reset()
  filterSize.reset()
  handInput.gesture.kind = 'none'
}

function update(result, aspect) {
  const lm = result.landmarks[0]
  if (!lm || !document.hasFocus()) return lose()

  // Mirror x so the screen behaves like a mirror.
  // z: depth relative to the wrist, roughly in the same scale as x.
  const hand = lm.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }))
  handInput.hand = hand

  const now = performance.now() / 1000
  const raw = toScreen(palm(hand))
  handInput.cursor = { x: filterX(raw.x, now), y: filterY(raw.y, now) }
  handInput.present = true
  handInput.size = filterSize(handSize(hand, aspect), now)

  const g = handInput.gesture
  const curl = curlRatio(hand, aspect)
  fist = fist ? curl < HANDS.fistOff : curl < HANDS.fistOn
  handInput.fist = fist
  if (fist) {
    // A fist ends a pinch or an orbit without a tap, and grabs.
    if (g.kind !== 'grab') beginGesture('grab')
    if (movedFromStart() > HANDS.tapMaxMove) spent = true // a pan
    tapIfHeld()
    pinched = false
    pinchLocked = true
    handInput.pinching = false
    return
  }
  if (g.kind === 'grab') endGesture()

  const ratio = pinchRatio(hand, aspect)
  pinched = pinched ? ratio < HANDS.pinchOff : ratio < HANDS.pinchOn
  if (pinchLocked) {
    if (ratio < HANDS.pinchOff) pinched = false
    else pinchLocked = false
  }
  handInput.pinching = pinched
  const open = !pinched && ratio >= HANDS.pinchOff

  if (pinched && g.kind === 'none') beginGesture('pinch')
  else if (!pinched && g.kind !== 'none') endGesture()
  else if (g.kind === 'pinch' && movedFromStart() > HANDS.tapMaxMove) {
    g.kind = 'drag'
    spent = true
    g.start = { ...handInput.cursor } // orbit from here, so the tap dead zone doesn't jump
  } else if (g.kind === 'pinch') tapIfHeld()

  if (open) spent = false
}

function beginGesture(kind) {
  const g = handInput.gesture
  g.id++
  g.kind = kind
  g.start = { ...handInput.cursor }
  g.startedAt = performance.now()
}

function endGesture() {
  const g = handInput.gesture
  if (g.kind === 'pinch') tap()
  g.kind = 'none'
}

// Closed and still for a while: a tap. The gesture goes on, so moving after it still drags.
function tapIfHeld() {
  if (performance.now() - handInput.gesture.startedAt >= HANDS.holdToTap) tap()
}

function tap() {
  if (spent) return
  spent = true
  emit('tap', { ...handInput.gesture.start })
}

function movedFromStart() {
  return Math.sqrt(dist2(handInput.cursor, handInput.gesture.start))
}

// --- geometry --------------------------------------------------------------

// Palm centre: doesn't move when the fingers pinch, so the cursor stays put.
function palm(h) {
  const pts = [h[WRIST], h[INDEX_MCP], h[MIDDLE_MCP], h[PINKY_MCP]]
  return {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  }
}

// Palm size in units of the image height: the three sides of the palm triangle
// (wrist, index knuckle, pinky knuckle), summed. Measured in 3D (with MediaPipe's
// relative z), so turning or tilting the hand barely changes it; only moving it
// nearer to or further from the camera does. Knuckles, not fingertips, so a
// pinch or a fist doesn't change it either.
function handSize(h, aspect) {
  const d = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y, (a.z - b.z) * aspect)
  return d(h[WRIST], h[INDEX_MCP]) + d(h[WRIST], h[PINKY_MCP]) + d(h[INDEX_MCP], h[PINKY_MCP])
}

// Thumb-index distance divided by palm size, so it works near and far from the camera.
function pinchRatio(h, aspect) {
  const d = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)
  return d(h[THUMB_TIP], h[INDEX_TIP]) / Math.max(d(h[WRIST], h[MIDDLE_MCP]), 1e-6)
}

// How curled the four fingers are: each tip's distance to the wrist over its
// knuckle's, averaged. Open hand about 2, fist about 1.
function curlRatio(h, aspect) {
  const d = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)
  const ratios = FINGERS.map(([tip, mcp]) => d(h[tip], h[WRIST]) / Math.max(d(h[mcp], h[WRIST]), 1e-6))
  return ratios.reduce((s, r) => s + r, 0) / ratios.length
}

// Camera space (0..1) → viewport px, through the active area.
function toScreen(p) {
  const a = HANDS.activeArea
  const nx = clamp01((p.x - a.left) / (a.right - a.left))
  const ny = clamp01((p.y - a.top) / (a.bottom - a.top))
  return { x: nx * window.innerWidth, y: ny * window.innerHeight }
}

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

// One Euro filter (Casiez et al.): smooths jitter at rest, stays responsive when moving.
// `settings` returns { minCutoff, beta }; defaults to the cursor's.
function oneEuro(settings = () => HANDS) {
  let prev = null
  let dPrev = 0
  let tPrev = 0
  const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))

  const filter = (value, t) => {
    if (prev === null) {
      prev = value
      tPrev = t
      return value
    }
    const dt = Math.max(t - tPrev, 1e-3)
    tPrev = t
    const d = (value - prev) / dt
    dPrev += alpha(1, dt) * (d - dPrev)
    const { minCutoff, beta } = settings()
    const cutoff = minCutoff + beta * Math.abs(dPrev)
    prev += alpha(cutoff, dt) * (value - prev)
    return prev
  }
  filter.reset = () => {
    prev = null
    dPrev = 0
  }
  return filter
}

// --- hover over the house ----------------------------------------------------
// Which selectable part the hand points at (set by scene/HandControls.jsx,
// read by each Surface), so the hand gets the same hover outline as the mouse.

const hoverListeners = new Set()
export const handHover = {
  id: null,
  set(id) {
    if (id === handHover.id) return
    handHover.id = id
    for (const fn of hoverListeners) fn()
  },
  subscribe(fn) {
    hoverListeners.add(fn)
    return () => hoverListeners.delete(fn)
  },
}
