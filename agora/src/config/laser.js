// The laser's timing, for the player screens (ui/MaterialLaser.jsx) and the
// particles screens (particles/render/canvas.js), so they sweep together.
// In seconds, from the moment the material is sent (`sentAt` in the game). Both
// follow the real time, so a screen that drops frames still keeps up.

export const LASER = {
  //    sweep: when it starts to move · total: the whole player animation · dir: 1 in (from the top right), -1 out (back to it)
  in: { sweep: 1.5, total: 5.5, dir: 1 },
  out: { sweep: 3.3, total: 5.5, dir: -1 },
}
export const LEAD = 0.25 // it lights up this long before it moves
export const SWEEP = 1.3 // how long it takes from one side to the other

// How far along it is, 0…1, after a share t (0…1) of SWEEP: it picks up speed.
const POWER = 1.5
export const sweepEase = (t) => Math.min(1, Math.max(0, t)) ** POWER
export const END_SPEED = POWER // of sweepEase at the end: the wake leaves the screen at this speed

// That moment on this window's own clock (performance.now()). Without a usable
// one (another computer's clock is off, a screen that opened later): now.
const LATE_MS = 2000
export function laserStart(sentAt) {
  const age = Date.now() - Date.parse(sentAt)
  return performance.now() - (age >= 0 && age < LATE_MS ? age : 0)
}

// --- what both screens share, so they read as one moment --------------------
//
// The front: both screens fill diagonally, from the top-right corner (where
// the other hall's camera is) to the bottom-left one. landsAt(u, v): when a
// point (0…1 across, 0…1 down) is reached, as a share of the sweep (0…1).
// Going out it runs back: the material leaves through the top-right.
export const landsAt = (u, v) => (1 - u + v) / 2

// The dashed scanner window's tag, in the recognition boxes' style
// (particles/render/tracker.js): the material, how sure it is, how far.
export const scanTag = (label, loaded) => `${label} ${(0.8 + 0.19 * loaded).toFixed(2)} · ${Math.round(loaded * 100)}%`
