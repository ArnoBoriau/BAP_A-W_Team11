// A phone or tablet: lighter drawing (fewer houses, coarser shadows, fewer
// pixels), so it keeps up and doesn't run out of memory.
export const HANDHELD = matchMedia('(pointer: coarse)').matches
export const DPR = [1, HANDHELD ? 1.5 : 2]
