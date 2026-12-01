// The house: the designer's model (public/models/house.glb, exported from
// Blender) and what the game makes of it.
// Pure data: no React, no Three.js. The renderer reads this, the UI reads
// this, and the game state is built from it before the model has loaded:
// house.manifest.json (written by scripts/house-manifest.mjs) lists every
// mesh in the model with its box in the world, already moved so the house
// stands on the origin.
// Axes as in the model: x runs east, z runs south, y up, in metres.
//
// Everything follows the names in the model, e.g.
//   Wall_G_Outer_West_Office      a wall, ground floor (G) or upper floor (U),
//   Wall_U_Inner_Landing_East     inside or outer wall, its side, its room
//   Floor_G_Living                a room's floor, ground (G) or upper (U)
//   Window_U_North_Master         a window (only its frame, see classify)
// Each of those is one surface the players can give a material. The roof,
// the parapets, the porch, the terrace, the foundation and the canopy are
// the outside's surfaces.
// Everything else (furniture, windows, doors, stairs…) is scenery: always
// drawn as the line drawing, never filled in.
//
// A turn is about a storey: the ground floor, the upper floor, then the
// outside. Within a storey every room has its own floor.
// An outer wall is one object, so its inside and its façade get the same
// material.

import MANIFEST from './house.manifest.json'

export const MODEL_URL = '/models/house.glb'
// Added to every position in the model to put the house on the origin.
export const MODEL_OFFSET = MANIFEST.offset

export const OUTSIDE_ID = 'outside'

// In the order the game goes through them (see turnRoom in state/game.js).
const AREA_LABELS = [
  ['ground', 'Ground floor'],
  ['upper', 'Upper floor'],
  [OUTSIDE_ID, 'Outside'],
]

// Storeys, bottom to top. While a storey is in focus, the ones above it
// are hidden, so the camera can look into it (see visibleIn).
export const LEVELS = ['site', 'ground', 'upper', 'roof']

// rotationY: the camera azimuth that looks straight at a wall on that side
// from inside the house (north = −z).
const SIDES = {
  North: { rotationY: 0, outward: [0, -1] },
  East: { rotationY: -Math.PI / 2, outward: [1, 0] },
  South: { rotationY: Math.PI, outward: [0, 1] },
  West: { rotationY: Math.PI / 2, outward: [-1, 0] },
}

const STOREY = { G: 'ground', U: 'upper' }

// Several meshes that are one surface to the players.
const GROUPS = [
  { id: 'Parapets', test: /^Parapet_Roof_/, kind: 'wall', label: 'Parapets', areaId: OUTSIDE_ID, level: 'roof' },
  { id: 'Porch', test: /^(Porch_|Steps_Front_)/, kind: 'floor', label: 'Porch', areaId: OUTSIDE_ID, level: 'site' },
]

// "KidsRoomBay" → "kids room bay"
const words = (name) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()

// What one mesh of the model is to the game: part of a surface, or scenery.
function classify(name) {
  const group = GROUPS.find((g) => g.test.test(name))
  if (group) return { surface: group }

  const wall = name.match(/^Wall_([GU])_(Inner|Outer)_(.+)$/)
  if (wall) {
    const [, storey, where, rest] = wall
    const parts = rest.split('_')
    const side = parts.find((p) => SIDES[p])
    const detail = parts.filter((p) => !SIDES[p]).map(words).join(', ')
    const outer = where === 'Outer'
    const label = `${side ?? ''} ${outer ? 'outer wall' : 'wall'}`.trim() + (detail ? ` (${detail})` : '')
    return {
      surface: { id: name, kind: 'wall', label, areaId: STOREY[storey], level: STOREY[storey], side, exterior: outer },
    }
  }

  // A window in the model is only its frame (and sill): the frame is part of
  // its wall, and the window itself is a pane made to fit in the frame (see
  // buildSurfaces). That pane takes any material (plastic windows are fine,
  // see fits in state/game.js) and folds with the wall.
  const pane = name.match(/^Window_([GU])_(.+)$/)
  if (pane) {
    const [, storey, rest] = pane
    const parts = rest.split('_')
    const side = parts.find((p) => SIDES[p])
    const detail = parts.filter((p) => !SIDES[p]).map(words).join(', ')
    const label = `${side ?? ''} window`.trim() + (detail ? ` (${detail})` : '')
    return { window: { id: name, kind: 'window', label, areaId: STOREY[storey], level: STOREY[storey] } }
  }

  // A room's floor: Floor_G_Living, Floor_U_KidsRoom… (a flat plane on the
  // storey's slab), each its own surface.
  const roomFloor = name.match(/^Floor_([GU])_(.+)$/)
  if (roomFloor) {
    const [, storey, room] = roomFloor
    const label = words(room).replace(/^./, (c) => c.toUpperCase()) + ' floor'
    return { surface: { id: name, kind: 'floor', label, areaId: STOREY[storey], level: STOREY[storey] } }
  }
  // The storeys' slabs, under the room floors: what shows of them is outside
  // (the foundation's edge, the upper slab's edge and the canopy over the terrace).
  if (name === 'Floor_Ground_Slab') {
    return { surface: { id: name, kind: 'floor', label: 'Foundation', areaId: OUTSIDE_ID, level: 'ground' } }
  }
  if (name === 'Floor_Upper_Slab') {
    return { surface: { id: name, kind: 'floor', label: 'Canopy', areaId: OUTSIDE_ID, level: 'upper' } }
  }

  if (name === 'Balcony_BackWall') {
    return {
      surface: { id: name, kind: 'wall', label: 'Balcony wall', areaId: 'upper', level: 'upper', side: 'South', exterior: true },
    }
  }
  if (name === 'Roof') return { surface: { id: name, kind: 'floor', label: 'Roof', areaId: OUTSIDE_ID, level: 'roof' } }
  if (name === 'Terrace_Patio') {
    return { surface: { id: name, kind: 'floor', label: 'Terrace', areaId: OUTSIDE_ID, level: 'site' } }
  }
  return { scenery: true }
}

// The storey a piece of scenery belongs to, from how high it stands.
const LEVEL_FLOORS = (() => {
  const top = (name) => MANIFEST.meshes.find((m) => m.name === name).max[1]
  return { ground: top('Floor_Ground_Slab') - 0.3, upper: top('Floor_Upper_Slab') - 0.3, roof: top('Roof') - 0.3 }
})()
function levelAt(minY) {
  if (minY >= LEVEL_FLOORS.roof) return 'roof'
  if (minY >= LEVEL_FLOORS.upper) return 'upper'
  if (minY >= LEVEL_FLOORS.ground) return 'ground'
  return 'site'
}

const union = (boxes) => ({
  min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]))),
  max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]))),
})

// The openings to cut out of the walls, as boxes in the world:
// { [wall mesh name]: [{ min, max }, ...] }.
// In the model, most windows and doors stand inside a solid wall: the wall
// has no hole for them, so a wall that gets a material buries its windows.
// Each window and door cuts its own size out of the wall it stands in,
// through the wall's whole thickness (useHouseModel.js does the cutting).
// Where the model already has the hole, cutting it again changes nothing.
// The front door is a group of meshes: its frame is the opening.
//
// The doors, and the curtains and blinds in front of the windows, go with
// their wall: drawn as scenery, they fold down with it (see `attached` on a
// surface). A window is a surface of its own that folds with its wall (see
// `fold`).
const OPENING_GROUPS = [{ name: 'Door_Front', test: /^Door_Front_Frame_/ }]
const WALL_MESH = /^(Wall_|Balcony_BackWall$)/
const HANGING = /^(Curtain_|Blind_)/
const MARGIN = 0.05 // how far an opening's centre may stick out of its wall
const HANG_DISTANCE = 0.6 // how far a curtain may hang from its wall

function buildOpenings() {
  const grouped = (name) => OPENING_GROUPS.some((g) => name.startsWith(`${g.name}_`))
  const openings = MANIFEST.meshes
    .filter((m) => /^(Window_|Door_)/.test(m.name) && !grouped(m.name))
    .map((m) => ({ ...m, parts: [m.name] }))
  for (const group of OPENING_GROUPS) {
    const frame = MANIFEST.meshes.filter((m) => group.test.test(m.name))
    const parts = MANIFEST.meshes.filter((m) => m.name.startsWith(`${group.name}_`)).map((m) => m.name)
    if (frame.length) openings.push({ name: group.name, ...union(frame), parts })
  }
  const walls = MANIFEST.meshes.filter((m) => WALL_MESH.test(m.name))
  const centreOf = (m) => [0, 1, 2].map((i) => (m.min[i] + m.max[i]) / 2)
  const cuts = {}
  const attached = {} // { [wall mesh name]: [mesh names] }
  const wallOf = {} // { [opening mesh name]: wall mesh name }
  const panes = {} // { [window mesh name]: { min, max } }
  for (const opening of openings) {
    const centre = centreOf(opening)
    const wall = walls.find((w) => [0, 1, 2].every((i) => centre[i] >= w.min[i] - MARGIN && centre[i] <= w.max[i] + MARGIN))
    if (!wall) continue
    // Through the wall: across its thin side, past both faces.
    const across = wall.max[0] - wall.min[0] < wall.max[2] - wall.min[2] ? 0 : 2
    const min = [...opening.min]
    const max = [...opening.max]
    min[across] = wall.min[across] - 0.1
    max[across] = wall.max[across] + 0.1
    ;(cuts[wall.name] ??= []).push({ min, max })
    for (const part of opening.parts) wallOf[part] = wall.name
    if (opening.name.startsWith('Window_')) panes[opening.name] = paneIn(opening, wall, across)
    if (!opening.name.startsWith('Window_')) (attached[wall.name] ??= []).push(...opening.parts)
  }
  // A curtain goes with its window's wall (Curtain_G_North_Kitchen hangs at
  // Window_G_North_Kitchen); otherwise with the nearest wall on the same side
  // of its storey (Curtain_G_North_BackDoor: the north wall).
  const gap = (a, b, i) => Math.max(0, a.min[i] - b.max[i], b.min[i] - a.max[i])
  for (const curtain of MANIFEST.meshes.filter((m) => HANGING.test(m.name))) {
    const rest = curtain.name.replace(HANGING, '') // "G_North_Kitchen"
    const byName = wallOf[`Window_${rest}`]
    if (byName) {
      ;(attached[byName] ??= []).push(curtain.name)
      continue
    }
    const [storey, side] = rest.split('_')
    const centre = centreOf(curtain)
    const near = walls
      .filter((w) => w.name.startsWith(`Wall_${storey}_`) && w.name.includes(`_${side}`))
      .filter((w) => centre[1] >= w.min[1] && centre[1] <= w.max[1])
      .map((w) => ({ w, d: Math.hypot(gap(curtain, w, 0), gap(curtain, w, 2)) }))
      .sort((a, b) => a.d - b.d)[0]
    if (near && near.d <= HANG_DISTANCE) (attached[near.w.name] ??= []).push(curtain.name)
  }
  return { cuts, attached, wallOf, panes }
}

// The pane in a window's frame: the frame's box, a bar's width in from its
// edges (so its edges hide in the frame and clear the sill), thin, in the
// middle of the wall.
const BAR = 0.06
const PANE_THICKNESS = 0.02
function paneIn(window, wall, across) {
  const min = window.min.map((v) => v + BAR)
  const max = window.max.map((v) => v - BAR)
  const middle = (wall.min[across] + wall.max[across]) / 2
  min[across] = middle - PANE_THICKNESS / 2
  max[across] = middle + PANE_THICKNESS / 2
  return { min, max }
}
const openings = buildOpenings()
export const OPENINGS = openings.cuts
// The panes the model doesn't have, as boxes: { [mesh name]: { min, max } }
// (useHouseModel.js makes them). A window surface is its pane.
export const PANES = Object.fromEntries(Object.entries(openings.panes).map(([name, box]) => [paneName(name), box]))
function paneName(window) {
  return `${window}_Pane`
}
const ATTACHED_TO = Object.fromEntries(
  Object.entries(openings.attached).flatMap(([wall, names]) => names.map((name) => [name, wall])),
)

// Each surface is an independently configurable element: one or more meshes
// of the model.
//   id, roomId        the surface and the area (turn) it belongs to
//   kind              'wall' | 'floor' | 'window' (which materials fit, see fits
//                     in state/game.js)
//   label             "West outer wall (office)", "Floor", "Roof"…
//   level             the storey it stands on (see LEVELS)
//   meshes            the names of its meshes in the model (a window: its
//                     pane, made by useHouseModel.js, see PANES)
//   box               its box in the world: { min, max }
//   side, rotationY   for a wall that faces one way: its side, and the camera
//                     azimuth that looks at it from inside
//   outward           [x, z] the direction its outside faces
//   exterior          an outer wall
//   attached          meshes of the scenery that go with it: a wall's doors
//                     and curtains (drawn as scenery, folding with it)
//   fold              how it folds down in the cutaway (walls, and windows
//                     with their wall): { base, centre: [x, z], outward }, or
//                     null for one that never folds
function buildSurfaces() {
  const surfaces = new Map()
  const scenery = []
  const windows = []
  for (const mesh of MANIFEST.meshes) {
    const { surface, window } = classify(mesh.name)
    if (ATTACHED_TO[mesh.name]) continue // drawn with its wall
    if (window && openings.wallOf[mesh.name]) {
      windows.push({ mesh, window })
      continue
    }
    if (!surface) {
      scenery.push({ name: mesh.name, level: levelAt(mesh.min[1]) })
      continue
    }
    const existing = surfaces.get(surface.id)
    if (existing) {
      existing.meshes.push(mesh.name)
      existing.box = union([existing.box, mesh])
      continue
    }
    const { id, kind, label, areaId, level, side, exterior = false } = surface
    surfaces.set(id, {
      id,
      roomId: areaId,
      kind,
      label,
      level,
      meshes: [mesh.name],
      box: { min: mesh.min, max: mesh.max },
      side: side ?? null,
      rotationY: side ? SIDES[side].rotationY : null,
      outward: side ? SIDES[side].outward : null,
      exterior,
      facade: false,
      attached: openings.attached[id] ?? [],
    })
  }
  // A window's frame is part of its wall: it takes the wall's material.
  for (const { mesh } of windows) {
    const wall = surfaces.get(openings.wallOf[mesh.name])
    wall.meshes.push(mesh.name)
    wall.box = union([wall.box, mesh])
  }

  // A wall folds towards its foot, when the camera is on its outside.
  const foldOf = (s) =>
    s.outward && { base: s.box.min[1], centre: [(s.box.min[0] + s.box.max[0]) / 2, (s.box.min[2] + s.box.max[2]) / 2], outward: s.outward }
  for (const s of surfaces.values()) s.fold = (s.kind === 'wall' && foldOf(s)) || null

  // The window itself: the pane in its frame, folding exactly like its wall.
  for (const { mesh, window } of windows) {
    const wall = surfaces.get(openings.wallOf[mesh.name])
    const { id, kind, label, areaId, level } = window
    surfaces.set(id, {
      id,
      roomId: areaId,
      kind,
      label,
      level,
      meshes: [paneName(mesh.name)],
      box: openings.panes[mesh.name],
      side: wall.side,
      rotationY: wall.rotationY,
      outward: wall.outward,
      exterior: false,
      facade: false,
      attached: [],
      fold: wall.fold,
    })
  }
  return { surfaces: [...surfaces.values()], scenery }
}

const built = buildSurfaces()
export const SURFACES = built.surfaces
export const SURFACES_BY_ID = Object.fromEntries(SURFACES.map((s) => [s.id, s]))
// The meshes that aren't surfaces: { name, level }.
export const SCENERY = built.scenery

// Everything a turn can be about, with its extent (for the camera):
//   x, z   [from, to] in metres
//   eyeY   the height the camera looks at: a little above its floor
const EYE_HEIGHT = 0.9
function areaOf([id, label]) {
  const own = id === OUTSIDE_ID ? SURFACES : SURFACES.filter((s) => s.roomId === id)
  const box = union(own.map((s) => s.box))
  const floors = own.filter((s) => s.kind === 'floor' && s.level !== 'roof')
  const floorY = floors.length ? Math.min(...floors.map((s) => s.box.max[1])) : 0
  return { id, label, x: [box.min[0], box.max[0]], z: [box.min[2], box.max[2]], eyeY: floorY + EYE_HEIGHT }
}
export const AREAS = AREA_LABELS.map(areaOf)
export const AREAS_BY_ID = Object.fromEntries(AREAS.map((a) => [a.id, a]))
export const OUTSIDE = AREAS_BY_ID[OUTSIDE_ID]

// Where the camera goes for an area: the storey's main room's floor, or the roof.
const FOCUS = { ground: 'Floor_G_Living', upper: 'Floor_U_Landing', [OUTSIDE_ID]: 'Roof' }
export const areaFocusId = (areaId) => FOCUS[areaId]

// Is a storey shown while this area is in focus? The storeys above the one
// in focus are hidden; the outside (or no focus) shows the whole house.
export function visibleIn(level, focusAreaId) {
  const top = LEVELS.includes(focusAreaId) ? LEVELS.indexOf(focusAreaId) : LEVELS.length - 1
  return LEVELS.indexOf(level) <= top
}


// Footprint of everything that's drawn, for the plinth under it.
const everything = union(MANIFEST.meshes)
export const FOOTPRINT = {
  width: everything.max[0] - everything.min[0],
  depth: everything.max[2] - everything.min[2],
  centre: [(everything.min[0] + everything.max[0]) / 2, (everything.min[2] + everything.max[2]) / 2],
}

// "the kitchen floor", "the west outer wall (office)", "the roof"
export function placeName(surface) {
  return `the ${surface.label.toLowerCase()}`
}

// Each surface's own finish. The house starts as a blueprint: nothing filled in
// yet (null), the players fill it in storey by storey. Glass isn't in here: see
// DEFAULT_GLAZING.
export const DEFAULT_ROOM_CONFIG = Object.fromEntries(SURFACES.map((s) => [s.id, null]))

// Glass (a `through` material) is kept apart from the finishes, as
// { surfaceId: materialId }. On the model, glass simply fills that surface:
// a wall of glass. The finish underneath stays as it was.
export const DEFAULT_GLAZING = {}

// Two surfaces that are halves of the same wall. The model's walls are whole
// (inside and outside in one object), so there are none.
export const overlaps = () => false

// Where glass on another half of the same wall opens a surface: never, see overlaps.
export const glassOpenings = () => ({})
