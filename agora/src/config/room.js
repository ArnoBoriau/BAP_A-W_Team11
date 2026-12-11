// The house: the designer's model (public/models/house.glb, exported from
// Blender) and what the game makes of it.
// Pure data: no React, no Three.js. The renderer reads this, the UI reads
// this, and the game state is built from it before the model has loaded:
// house.manifest.json (written by scripts/house-manifest.mjs) lists every
// mesh in the model with its box in the world, already moved so the house
// stands on the origin, and each room floor's footprint.
// Axes as in the model: x runs east, z runs south, y up, in metres.
//
// The model is built for the game: every surface a player can fill in is its
// own mesh, named after what it is, and one mesh is one surface:
//   Floor_Living             a room's floor: the rooms of the house
//   Wall_Living_West         a room's wall: only its inside face (one-sided),
//   Wall_KidsRoom_South_2    numbered when a room has more on one side
//   Facade_West_Ground_2     the outside of a wall: each flat stretch of the
//                            outside its own (per side and storey, numbered
//                            north to south, west to east), so a player fills
//                            in one stretch, not a whole side. Export from
//                            3D-house-facades.blend, not 3D-house-code.blend:
//                            that one has a single Facade_West_Ground per side
//                            and storey (still read, but then the whole side
//                            is one choice). Export without applying the
//                            modifiers: the light model (about 49k vertices)
//   Glass_Living_West_1      a window (Window_Living_West_1 is its frame,
//                            which goes with the room's wall)
//   WallCore_Ground          the tops of a storey's walls (scenery)
// The roof, the parapets, the porch, the terrace, the foundation and the
// canopy are surfaces of the outside.
//   Dining_Chair_O1          furniture: a surface too, in the room it stands
//   Kitchen_Stool_2          in (outside when it's in none). Pieces whose names
//                            differ only in their number are one set and get
//                            one material together (all six dining chairs).
// What's left (doors, curtains, stairs, railings, posts) is scenery: always
// drawn in white plaster, never filled in.
//
// A part can be filled in anywhere, any turn. The rooms (AREAS) are for the
// camera and for what folds and hides around the room in focus.

import MANIFEST from './house.manifest.json'

export const MODEL_URL = '/models/house.glb'
// Added to every position in the model to put the house on the origin.
export const MODEL_OFFSET = MANIFEST.offset

export const OUTSIDE_ID = 'outside'

// What the players read for a room in the model (by the name in its floor,
// Floor_KidsRoom: KidsRoom), in plan order (the dev screen steps through
// them). A room the model adds later comes last on its storey, called by its
// name ("Guest room").
const ROOM_LABELS = {
  Hall: 'Hall',
  Living: 'Living room',
  Kitchen: 'Kitchen',
  Office: 'Office',
  Landing: 'Landing',
  Master: 'Master bedroom',
  KidsRoom: 'Kids room',
  Bathroom: 'Bathroom',
  Storage: 'Storage',
}

// Storeys, bottom to top. While a room is in focus, the storeys above its
// own are hidden, so the camera can look into it (see visibleIn).
export const LEVELS = ['site', 'ground', 'upper', 'roof']
const STOREY = { Ground: 'ground', Upper: 'upper' }

// The compass, as directions on the ground ([x, z], north = −z).
// rotationY: the camera azimuth that looks straight at a wall on that side
// of a room, from inside it.
const SIDES = {
  North: { rotationY: 0, direction: [0, -1] },
  East: { rotationY: -Math.PI / 2, direction: [1, 0] },
  South: { rotationY: Math.PI, direction: [0, 1] },
  West: { rotationY: Math.PI / 2, direction: [-1, 0] },
}
const OPPOSITE = { North: 'South', South: 'North', East: 'West', West: 'East' }

// "KidsRoomBay" → "kids room bay"
const words = (name) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
const capitalised = (text) => text.replace(/^./, (c) => c.toUpperCase())

const union = (boxes) => ({
  min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]))),
  max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]))),
})
const centreOf = (m) => [0, 1, 2].map((i) => (m.min[i] + m.max[i]) / 2)
const MESH = Object.fromEntries(MANIFEST.meshes.map((m) => [m.name, m]))

// The storey something belongs to, from how high it stands.
const LEVEL_FLOORS = (() => {
  const top = (name) => MESH[name].max[1]
  return { ground: top('Floor_Ground_Slab') - 0.3, upper: top('Floor_Upper_Slab') - 0.3, roof: top('Roof') - 0.3 }
})()
function levelAt(minY) {
  if (minY >= LEVEL_FLOORS.roof) return 'roof'
  if (minY >= LEVEL_FLOORS.upper) return 'upper'
  if (minY >= LEVEL_FLOORS.ground) return 'ground'
  return 'site'
}

// The rooms, from the room floors: { id, name, label, level, floor, box, footprint }.
const ROOM_FLOOR = /^Floor_(?!Ground_Slab$|Upper_Slab$)(.+)$/
const ROOM_ORDER = Object.keys(ROOM_LABELS)
const rank = (room) => (ROOM_ORDER.includes(room.name) ? ROOM_ORDER.indexOf(room.name) : ROOM_ORDER.length)
export const ROOMS = MANIFEST.meshes
  .map((mesh) => ({ mesh, match: mesh.name.match(ROOM_FLOOR) }))
  .filter(({ match }) => match)
  .map(({ mesh, match: [, name] }) => ({
    id: words(name).replace(/ /g, '-'), // "kids-room"
    name,
    label: ROOM_LABELS[name] ?? capitalised(words(name)),
    level: levelAt(mesh.min[1]),
    floor: mesh.name,
    box: { min: mesh.min, max: mesh.max },
    footprint: mesh.footprint ?? [],
  }))
  .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || rank(a) - rank(b))
const ROOM_BY_NAME = Object.fromEntries(ROOMS.map((r) => [r.name, r]))

// The room on a storey whose floor is at (x, z), or null.
function roomAt(x, z, level) {
  const inTriangle = ([a, b, c]) => {
    const side = (p, q) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])
    const [d1, d2, d3] = [side(a, b), side(b, c), side(c, a)]
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
  }
  return ROOMS.find((r) => r.level === level && r.footprint.some(inTriangle)) ?? null
}

// Several meshes that are one surface to the players.
const GROUPS = [
  { id: 'Parapets', test: /^Parapet_Roof_/, kind: 'wall', label: 'Parapets', areaId: OUTSIDE_ID, level: 'roof' },
  { id: 'Porch', test: /^(Porch_|Steps_Front_)/, kind: 'floor', label: 'Porch', areaId: OUTSIDE_ID, level: 'site' },
]

// The surfaces of the outside that aren't walls.
const OUTSIDE_FLOORS = {
  // the storeys' slabs, under the room floors: what shows of them is outside
  // (the foundation's edge, the upper slab's edge and the canopy over the terrace)
  Floor_Ground_Slab: 'Foundation',
  Floor_Upper_Slab: 'Canopy',
  Roof: 'Roof',
  Terrace_Patio: 'Terrace',
}

// Furniture (see the top of this file): everything in the model that isn't
// a surface, isn't hung on a wall (doors, curtains, see HANGING) and isn't
// part of the building itself.
const BUILDING = /^(Stairs|Stairwell_|Balcony_|Support_Post_)/
// A piece's set: its name without its number (Dining_Chair_O1, _W3 →
// Dining_Chair; Storage_Shelving_West_2 → Storage_Shelving_West).
const furnitureSet = (name) => name.replace(/_[A-Z]?\d+$/, '')
// What the players read for a set: the room in its name goes (they're in that
// room), a side comes first, several pieces are plural ("Dining chairs",
// "East counter", "Nightstands"). A name that reads wrong that way goes here.
const FURNITURE_LABELS = { Kitchen_Island: 'Kitchen island', Living_TV: 'TV', Living_TV_Unit: 'TV unit' }
const IN_NAME = new Set(['Hall', 'Living', 'Kitchen', 'Office', 'Kids', 'Master', 'Bathroom', 'Storage', 'Outdoor'])
function furnitureLabel(set, pieces) {
  if (FURNITURE_LABELS[set]) return FURNITURE_LABELS[set]
  let tokens = set.split('_')
  if (tokens.length > 1 && IN_NAME.has(tokens[0])) tokens = tokens.slice(1)
  const side = tokens.findIndex((t) => SIDES[t])
  if (side > 0) tokens = [tokens[side], ...tokens.filter((_, i) => i !== side)]
  let label = tokens.map((t) => words(t)).join(' ')
  if (pieces > 1 && !/(s|ing)$/.test(label)) label += 's'
  return capitalised(label)
}

// The walls' tops: drawn as scenery, but on the storey in focus they go down
// with the walls (scene/Scenery.jsx).
const WALL_TOPS = /^WallCore_/

// A room's wall: Wall_Living_West, Wall_KidsRoom_South_2.
// Its face looks into the room (normal: [x, z]), from the room's side of its box.
const ROOM_WALL = /^Wall_([A-Za-z]+)_(North|East|South|West)(?:_(\d+))?$/
const FACADE = /^Facade_(North|East|South|West)_(Ground|Upper)(?:_(\d+))?$/
const WINDOW = /^Glass_([A-Za-z]+)_(North|East|South|West)(?:_(\d+))?$/

const IN_FRONT = 0.3 // metres behind a wall where the next room's floor is looked for
const WALLS = MANIFEST.meshes
  .map((mesh) => ({ mesh, match: mesh.name.match(ROOM_WALL) }))
  .filter(({ match }) => match && ROOM_BY_NAME[match[1]])
  .map(({ mesh, match: [, room, side, number] }) => {
    const [dx, dz] = SIDES[side].direction
    const normal = [-dx, -dz] // into the room
    const axis = dx !== 0 ? 0 : 2
    const plane = normal[axis === 0 ? 0 : 1] > 0 ? mesh.max[axis] : mesh.min[axis]
    const level = ROOM_BY_NAME[room].level
    // an outer wall: no room's floor just behind it
    const [cx, , cz] = centreOf(mesh)
    const behind = [axis === 0 ? plane - normal[0] * IN_FRONT : cx, axis === 2 ? plane - normal[1] * IN_FRONT : cz]
    const outer = !roomAt(behind[0], behind[1], level)
    return { name: mesh.name, mesh, room: ROOM_BY_NAME[room], side, number, normal, axis, plane, level, outer }
  })

// How a part folds down in the cutaway (Surface.jsx): towards its foot,
// when depends on the room in focus and where the camera is.
//   { base, centre: [x, z], normal: [x, z] (the way it faces), owner, outer }
const foldOf = (wall) => ({
  base: wall.mesh.min[1],
  centre: [centreOf(wall.mesh)[0], centreOf(wall.mesh)[2]],
  normal: wall.normal,
  owner: wall.room.id,
  outer: wall.outer,
})
const facadeFold = (mesh, side) => ({
  base: mesh.min[1],
  centre: [centreOf(mesh)[0], centreOf(mesh)[2]],
  normal: SIDES[side].direction,
  owner: OUTSIDE_ID,
  outer: true,
})

// What hangs in or on a room's wall goes with it (folds down with it):
// window frames (drawn in the wall's material), doors and curtains (drawn as
// scenery). Its wall: the room's wall nearest to it that runs the same way
// and that it stands along. The front door is a group of meshes.
const HANG_DISTANCE = 0.6
function wallFor(box, room) {
  const across = box.max[0] - box.min[0] < box.max[2] - box.min[2] ? 0 : 2
  const along = 2 - across
  const centre = centreOf(box)
  return WALLS.filter((w) => w.axis === across && (!room || w.room === room))
    .filter((w) => centre[along] >= w.mesh.min[along] - 0.05 && centre[along] <= w.mesh.max[along] + 0.05)
    .filter((w) => centre[1] >= w.mesh.min[1] - 0.05 && centre[1] <= w.mesh.max[1] + 0.05)
    .map((w) => ({ w, d: Math.abs(centre[across] - w.plane) }))
    .filter(({ d }) => d <= HANG_DISTANCE)
    .sort((a, b) => a.d - b.d)[0]?.w
}
const HANGING = /^(Door_|Curtain_|Blind_)/
const FRONT_DOOR = /^Door_Front_/
function buildHanging() {
  const frames = {} // { [wall name]: [frame mesh names] }
  const attached = {} // { [wall name]: [scenery mesh names] }
  const wallOf = {} // { [mesh name]: wall }
  const hang = (names, box, room, into) => {
    const wall = wallFor(box, room)
    if (!wall) return
    ;(into[wall.name] ??= []).push(...names)
    for (const name of names) wallOf[name] = wall
  }
  for (const m of MANIFEST.meshes) {
    const frame = m.name.match(/^Window_([A-Za-z]+)_/)
    if (frame) hang([m.name], m, ROOM_BY_NAME[frame[1]], frames)
    else if (HANGING.test(m.name) && !FRONT_DOOR.test(m.name)) hang([m.name], m, null, attached)
  }
  const front = MANIFEST.meshes.filter((m) => FRONT_DOOR.test(m.name))
  if (front.length) hang(front.map((m) => m.name), union(front), null, attached)
  return { frames, attached, wallOf }
}
const hanging = buildHanging()

// Each surface is an independently configurable element: one or more parts
// of the model.
//   id, roomId        the surface and the area (turn) it belongs to
//   kind              'wall' | 'floor' | 'window' | 'furniture' (which materials fit, see
//                     fits in state/game.js)
//   label             "North wall", "Kitchen floor", "East façade, upper floor", "Dining chairs"…
//   level             the (lowest) storey it stands on (see LEVELS)
//   parts             what's drawn: [{ mesh, level, fold, attached }]
//                       mesh      a mesh of the model
//                       level     its storey: hidden with the storeys above
//                                 the room in focus
//                       fold      how it folds (with its wall), or null
//                       attached  scenery drawn and folding with it (doors,
//                                 curtains; window frames are its own parts)
//   box               its box in the world: { min, max }
//   side, rotationY   a wall: the side it's on (of its room; a façade: of the
//                     house), and the camera azimuth that looks straight at it
//   facade            a façade (the outside of the walls)
function buildSurfaces() {
  const surfaces = new Map()
  const scenery = []
  const furniture = {} // { [set]: [mesh] }
  const add = (surface) => surfaces.set(surface.id, surface)
  const base = { side: null, rotationY: null, facade: false }
  const walls = Object.fromEntries(WALLS.map((w) => [w.name, w]))

  for (const mesh of MANIFEST.meshes) {
    const { name } = mesh
    if (walls[name] || hanging.wallOf[name] || WINDOW.test(name)) continue
    const level = levelAt(mesh.min[1])
    const box = { min: mesh.min, max: mesh.max }
    const part = (lvl, fold = null) => ({ mesh: name, level: lvl, fold, attached: [] })

    const group = GROUPS.find((g) => g.test.test(name))
    if (group) {
      const existing = surfaces.get(group.id)
      if (existing) {
        existing.parts.push(part(group.level))
        existing.box = union([existing.box, mesh])
      } else {
        add({ ...base, id: group.id, roomId: group.areaId, kind: group.kind, label: group.label, level: group.level, parts: [part(group.level)], box })
      }
      continue
    }
    const room = name.match(ROOM_FLOOR) && ROOM_BY_NAME[name.match(ROOM_FLOOR)[1]]
    if (room) {
      add({ ...base, id: name, roomId: room.id, kind: 'floor', label: `${room.label} floor`, level: room.level, parts: [part(room.level)], box })
      continue
    }
    if (OUTSIDE_FLOORS[name]) {
      add({ ...base, id: name, roomId: OUTSIDE_ID, kind: 'floor', label: OUTSIDE_FLOORS[name], level, parts: [part(level)], box })
      continue
    }
    const facade = name.match(FACADE)
    if (facade) {
      const [, side, storey, number] = facade
      const lvl = STOREY[storey]
      const several = MANIFEST.meshes.some((m) => m.name !== name && m.name.startsWith(`Facade_${side}_${storey}_`))
      add({
        id: name,
        roomId: OUTSIDE_ID,
        kind: 'wall',
        label: `${side} façade${several ? ` ${number}` : ''}, ${storey.toLowerCase()} floor`,
        level: lvl,
        parts: [part(lvl, facadeFold(mesh, side))],
        box,
        side,
        rotationY: SIDES[OPPOSITE[side]].rotationY,
        facade: true,
      })
      continue
    }
    if (WALL_TOPS.test(name) || BUILDING.test(name)) scenery.push({ name, level, top: WALL_TOPS.test(name) })
    else (furniture[furnitureSet(name)] ??= []).push(mesh)
  }

  // The furniture, a set at a time: in the room under its middle (none: outside).
  for (const [set, meshes] of Object.entries(furniture)) {
    const box = union(meshes)
    const level = levelAt(box.min[1])
    const [cx, , cz] = centreOf(box)
    add({
      ...base,
      id: set,
      roomId: roomAt(cx, cz, level)?.id ?? OUTSIDE_ID,
      kind: 'furniture',
      label: furnitureLabel(set, meshes.length),
      level,
      parts: meshes.map((m) => ({ mesh: m.name, level, fold: null, attached: [] })),
      box,
    })
  }

  // A room's walls, with their window frames, doors and curtains.
  const numbered = (side, number) => `${side} wall${number ? ` ${number}` : ''}`
  for (const wall of WALLS) {
    const fold = foldOf(wall)
    const frames = hanging.frames[wall.name] ?? []
    add({
      ...base,
      id: wall.name,
      roomId: wall.room.id,
      kind: 'wall',
      label: numbered(wall.side, wall.number),
      level: wall.level,
      parts: [
        { mesh: wall.name, level: wall.level, fold, attached: hanging.attached[wall.name] ?? [] },
        ...frames.map((mesh) => ({ mesh, level: wall.level, fold, attached: [] })),
      ],
      box: union([wall.mesh, ...frames.map((f) => MESH[f])]),
      side: wall.side,
      rotationY: SIDES[wall.side].rotationY,
    })
  }

  // The windows: the glass, in its room, folding with the wall its frame is
  // in. A window takes any material (plastic windows are fine, see fits in
  // state/game.js).
  for (const mesh of MANIFEST.meshes) {
    const match = mesh.name.match(WINDOW)
    if (!match || !ROOM_BY_NAME[match[1]]) continue
    const [, roomName, side, number] = match
    const room = ROOM_BY_NAME[roomName]
    const wall = hanging.wallOf[mesh.name.replace(/^Glass_/, 'Window_')] ?? wallFor(mesh, room)
    add({
      id: mesh.name,
      roomId: room.id,
      kind: 'window',
      label: `${side} window${number ? ` ${number}` : ''}`,
      level: room.level,
      parts: [{ mesh: mesh.name, level: room.level, fold: wall ? foldOf(wall) : null, attached: [] }],
      box: { min: mesh.min, max: mesh.max },
      side,
      rotationY: SIDES[side].rotationY,
      facade: false,
    })
  }

  return { surfaces: [...surfaces.values()], scenery }
}

const built = buildSurfaces()
export const SURFACES = built.surfaces
export const SURFACES_BY_ID = Object.fromEntries(SURFACES.map((s) => [s.id, s]))
// The meshes that aren't surfaces: { name, level, top } (top: a storey's wall tops).
export const SCENERY = built.scenery

// Everything a turn can be about (the rooms, then the outside), with its
// extent (for the camera):
//   x, z    [from, to] in metres: a room's floor, the outside: everything
//   eyeY    the height the camera looks at: a little above its floor
//   level   a room's storey (null for the outside)
const EYE_HEIGHT = 0.9
const roomArea = (room) => ({
  id: room.id,
  label: room.label,
  x: [room.box.min[0], room.box.max[0]],
  z: [room.box.min[2], room.box.max[2]],
  eyeY: room.box.max[1] + EYE_HEIGHT,
  level: room.level,
})
const outsideArea = (() => {
  const box = union(SURFACES.map((s) => s.box))
  const ground = SURFACES.filter((s) => s.roomId === OUTSIDE_ID && s.kind === 'floor' && s.level !== 'roof')
  const floorY = Math.min(...ground.map((s) => s.box.max[1]))
  return { id: OUTSIDE_ID, label: 'Outside', x: [box.min[0], box.max[0]], z: [box.min[2], box.max[2]], eyeY: floorY + EYE_HEIGHT, level: null }
})()
export const AREAS = [...ROOMS.map(roomArea), outsideArea]
export const AREAS_BY_ID = Object.fromEntries(AREAS.map((a) => [a.id, a]))
export const OUTSIDE = outsideArea

// Where the camera goes for an area: the room's floor, or the roof.
export const areaFocusId = (areaId) => (areaId === OUTSIDE_ID ? 'Roof' : ROOMS.find((r) => r.id === areaId)?.floor)

// What the player can look at with the floor buttons (ui/FloorButtons.jsx),
// bottom to top: a storey (the ones above hidden, its walls folded down, as
// for a room on it) or the whole house from outside. A view's id works where
// an area's does (focusRoomId): the outside view is the outside area.
const STOREY_LABELS = { ground: 'Ground floor', upper: 'Upper floor' }
export const VIEWS = [
  ...Object.entries(STOREY_LABELS).map(([level, label]) => ({
    id: `floor-${level}`,
    label,
    level,
    x: OUTSIDE.x,
    z: OUTSIDE.z,
    eyeY: Math.min(...ROOMS.filter((r) => r.level === level).map((r) => r.box.max[1])) + EYE_HEIGHT,
  })),
  { ...OUTSIDE, label: 'Outside' },
]
export const VIEWS_BY_ID = Object.fromEntries(VIEWS.map((v) => [v.id, v]))

// The view an area is seen in: its storey's, or the outside (also for no area).
export const viewOf = (areaId) => {
  const level = AREAS_BY_ID[areaId]?.level
  return level ? `floor-${level}` : OUTSIDE_ID
}

// The storey of the area (or view) in focus: null for the outside or no focus.
export const focusLevelOf = (focusAreaId) => (AREAS_BY_ID[focusAreaId] ?? VIEWS_BY_ID[focusAreaId])?.level ?? null

// Is a storey shown while this area is in focus? The storeys above the
// focused room's are hidden; the outside (or no focus) shows the whole house.
export function visibleIn(level, focusAreaId) {
  const focusLevel = focusLevelOf(focusAreaId)
  return !focusLevel || LEVELS.indexOf(level) <= LEVELS.indexOf(focusLevel)
}

// Footprint of everything that's drawn, for the plinth under it.
const everything = union(MANIFEST.meshes)
export const FOOTPRINT = {
  width: everything.max[0] - everything.min[0],
  depth: everything.max[2] - everything.min[2],
  centre: [(everything.min[0] + everything.max[0]) / 2, (everything.min[2] + everything.max[2]) / 2],
}

// "the kitchen floor", "the north wall", "the east façade", "the roof"
export function placeName(surface) {
  return `the ${surface.label.toLowerCase()}`
}

// Each surface's own finish. The house starts as white plaster: nothing filled in
// yet (null), the players fill it in room by room. Glass isn't in here: see
// DEFAULT_GLAZING.
export const DEFAULT_ROOM_CONFIG = Object.fromEntries(SURFACES.map((s) => [s.id, null]))

// Glass (a `through` material) is kept apart from the finishes, as
// { surfaceId: materialId }. On the model, glass simply fills that surface:
// a wall of glass. The finish underneath stays as it was.
export const DEFAULT_GLAZING = {}

// Two surfaces that are halves of the same wall: not used on the model (each
// side of a wall is its own mesh, with its own material).
export const overlaps = () => false

// Where glass on another half of the same wall opens a surface: never, see overlaps.
export const glassOpenings = () => ({})
