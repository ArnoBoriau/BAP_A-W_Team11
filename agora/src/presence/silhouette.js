// The person in front of THIS screen, cut out of the camera image and made
// unrecognisable before anything leaves the window (the designers' "Abstract
// camera" frames, Figma BAP - Design → Design process).
//
//   camera frame → selfie segmenter (MediaPipe) → who is the person (a mask)
//                → shrunk to SILHOUETTE.cols × rows (48 × 36)
//                → per cell: how much is person (0…255) and how light (0…255,
//                  only inside the person, in a few levels)
//
// At 48 × 36 a face is about 6 × 8 cells: the shape of a head, hair and
// shoulders survives, eyes, nose and mouth don't. The background is dropped
// entirely. That tiny image is all that goes to the other hall
// (presence/poseLink.js); the video itself never leaves this window.
// presence/ghost.js blurs, tints and grains it into the glowing figure.

import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'
import { WASM_URL } from '../hands/config'

export const SILHOUETTE = {
  cols: 48, // lower = more abstract; 48 × 36 keeps a face unreadable
  rows: 36,
  levels: 16, // lightness steps inside the person
  everyMs: 66, // ~15 images a second is plenty for a soft, blurred figure
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite'

// One model per window (StrictMode mounts twice).
let segmenterPromise = null
function loadSegmenter() {
  segmenterPromise ??= FilesetResolver.forVisionTasks(WASM_URL).then((fileset) =>
    create(fileset, 'GPU').catch(() => create(fileset, 'CPU')),
  )
  segmenterPromise.catch(() => (segmenterPromise = null))
  return segmenterPromise
}
const create = (fileset, delegate) =>
  ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  })

// Calls onImage({ cols, rows, data }) ~15× a second, data = Uint8Array of
// cols × rows × 2 (person, lightness), mirrored like a selfie (as the pose
// points are). Returns stop(). If the model can't load, it just never calls.
export function startSilhouette(video, onImage) {
  const { cols, rows, levels, everyMs } = SILHOUETTE
  let stopped = false
  let raf = 0
  const small = document.createElement('canvas')
  small.width = cols
  small.height = rows
  const sctx = small.getContext('2d', { willReadFrequently: true })
  sctx.imageSmoothingQuality = 'high'

  loadSegmenter()
    .then((segmenter) => {
      if (stopped) return
      let last = 0
      let lastTime = -1
      const loop = (now) => {
        raf = requestAnimationFrame(loop)
        if (now - last < everyMs || video.readyState < 2) return
        last = now
        const time = Math.max(now, lastTime + 1) // VIDEO mode wants increasing timestamps
        lastTime = time

        // the frame, mirrored and shrunk: only its lightness is kept
        sctx.setTransform(-1, 0, 0, 1, cols, 0)
        sctx.drawImage(video, 0, 0, cols, rows)
        const pixels = sctx.getImageData(0, 0, cols, rows).data

        segmenter.segmentForVideo(video, time, (result) => {
          const mask = result.confidenceMasks?.[0]
          if (!mask || stopped) return
          const m = mask.getAsFloat32Array()
          const mw = mask.width
          const mh = mask.height
          const data = new Uint8Array(cols * rows * 2)
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              // the person share of this cell: 3 × 3 samples of the mask (mirrored)
              let sum = 0
              for (let sy = 0; sy < 3; sy++) {
                for (let sx = 0; sx < 3; sx++) {
                  const x = Math.min(mw - 1, Math.floor((1 - (c + (sx + 0.5) / 3) / cols) * mw))
                  const y = Math.min(mh - 1, Math.floor(((r + (sy + 0.5) / 3) / rows) * mh))
                  sum += m[y * mw + x]
                }
              }
              const person = sum / 9
              const i = r * cols + c
              const p = pixels.subarray(i * 4, i * 4 + 3)
              const light = (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255
              data[i * 2] = Math.round(person * 255)
              // lightness only inside the person, and only in a few steps
              data[i * 2 + 1] = person < 0.05 ? 0 : Math.round(Math.round(light * (levels - 1)) * (255 / (levels - 1)))
            }
          }
          onImage({ cols, rows, data })
        })
      }
      raf = requestAnimationFrame(loop)
    })
    .catch((err) => console.warn('Silhouette unavailable, the figure stays points-only:', err))

  return () => {
    stopped = true
    cancelAnimationFrame(raf)
  }
}

// For the network: the image as a short string, and back.
export function encodeImage({ cols, rows, data }) {
  let s = ''
  for (let i = 0; i < data.length; i++) s += String.fromCharCode(data[i])
  return { cols, rows, data: btoa(s) }
}

export function decodeImage(msg) {
  if (!msg?.data) return null
  const s = atob(msg.data)
  const data = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) data[i] = s.charCodeAt(i)
  return data.length === msg.cols * msg.rows * 2 ? { cols: msg.cols, rows: msg.rows, data } : null
}
