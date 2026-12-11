// A phone or tablet: lighter drawing (fewer houses, coarser shadows), so it
// keeps up and doesn't run out of memory.
export const HANDHELD = matchMedia('(pointer: coarse)').matches

// Pixels per CSS pixel for the 3D (the street and a house): 1, no retina
// rendering, on every screen. Sharper costs much more to draw (2 is four times
// the pixels).
export const DPR = 1
