// The loading screen. It's in index.html, not in React, so it's there before any
// code has arrived; here the code says how far along it is.

const screen = document.getElementById('loading')
const bar = document.getElementById('loading-bar')
let done = false

// share: 0…1. The bar glides there (the browser does that, so it keeps moving
// while the code is busy), and never goes back.
export function reached(share, seconds = 4) {
  if (done) return
  const now = new DOMMatrix(getComputedStyle(bar).transform).a
  bar.style.animation = 'none'
  bar.style.transition = 'none'
  bar.style.transform = `scaleX(${now})`
  bar.getBoundingClientRect() // or the browser skips straight to the end
  bar.style.transition = `transform ${seconds}s cubic-bezier(0.1, 0.7, 0.3, 1)`
  bar.style.transform = `scaleX(${Math.max(now, share)})`
}

// There's something to see: fade out.
export function opened() {
  if (done) return
  reached(1, 0.3)
  done = true
  setTimeout(() => (screen.dataset.leaving = 'true'), 300)
  setTimeout(() => screen.remove(), 1000)
}
