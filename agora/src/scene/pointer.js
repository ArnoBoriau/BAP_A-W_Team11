// What you see first takes the click: a part you can't pick (and the
// scenery: stairs, wall tops, doors) still stops the pointer, so the floor you
// look at goes before the storey under it. R3F only hits meshes with
// handlers, so an inert mesh needs these to be in the way.
const stop = (e) => e.stopPropagation()
export const BLOCK = { onClick: stop, onPointerOver: stop }
