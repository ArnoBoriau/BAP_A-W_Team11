// The house: the designer's model (public/models/house.glb, exported from
// Blender) and what the game makes of it.
// Pure data: no React, no Three.js. The renderer reads this, the UI reads
// this, and the game state is built from it before the model has loaded:
// house.manifest.json (written by scripts/house-manifest.mjs) lists every
// mesh in the model with its box in the world, already moved so the house
// stands on the origin, and each room floor's footprint.
// Axes as in the model: x runs east, z runs south, y up, in metres.
//
// Everything follows the names in the model, e.g.
//   Floor_G_Living                a room's floor, ground (G) or upper (U):
//                                 the rooms of the house
//   Wall_G_Outer_West_Office      a wall, ground floor or upper floor
//   Window_U_North_Master         a window's frame (part of its wall)
//   Glass_U_North_Master          its glass: the window itself
// The roof, the parapets, the porch, the terrace, the foundation and the
// canopy are surfaces of the outside. Everything else (furniture, doors,
// stairs…) is scenery: always drawn as the line drawing, never filled in.
//
// A wall has two sides, and each side belongs to the space it faces: a room,
// or the outside. A room's side of a wall is one of that room's walls (sides
// of the same room in one plane that touch are one wall, e.g. the hall's
// west wall runs on over the end of Wall_G_Outer_Entrance_West); the outside
// sides are the façades, one per compass side. See buildWalls.
//
// A turn is about a room: the ground floor's rooms, the upper floor's, then
// the outside.

import MANIFEST from './house.manifest.json'

export const MODEL_URL = '/models/house.glb'
// Added to every position in the model to put the house on the origin.
export const MODEL_OFFSET = MANIFEST.offset

export const OUTSIDE_ID = 'outside'

// What the players read for a room in the model (by the name in its floor,
// Floor_U_KidsRoom: KidsRoom), and the order the game goes through a
// storey's rooms in (see turnRoom in state/game.js). A room the model adds
// later comes last on its storey, called by its name ("Guest room").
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
const sideOf = ([x, z]) => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'East' : 'West') : z > 0 ? 'South' : 'North')

const STOREY = { G: 'ground', U: 'upper' }

// "KidsRoomBay" → "kids room bay"
const words = (name) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
const capitalised = (text) => text.replace(/^./, (c) => c.toUpperCase())

const union = (boxes) => ({
  min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]))),
  max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]))),
})
const centreOf = (m) => [0, 1, 2].map((i) => (m.min[i] + m.max[i]) / 2)
const MESH = Object.fromEntries(MANIFEST.meshes.map((m) => [m.name, m]))

// The rooms, from the room floors: { id, name, label, level, floor, box, footprint }.
const ROOM_ORDER = Object.keys(ROOM_LABELS)
const rank = (room) => (ROOM_ORDER.includes(room.name) ? ROOM_ORDER.indexOf(room.name) : ROOM_ORDER.length)
export const ROOMS = MANIFEST.meshes
  .map((mesh) => ({ mesh, match: mesh.name.match(/^Floor_([GU])_(.+)$/) }))
  .filter(({ match }) => match)
  .map(({ mesh, match: [, storey, name] }) => ({
    id: words(name).replace(/ /g, '-'), // "kids-room"
    name,
    label: ROOM_LABELS[name] ?? capitalised(words(name)),
    level: STOREY[storey],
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

// The walls: Wall_G_…, Wall_U_…, and the balcony's back wall.
const WALL_MESH = /^(Wall_|Balcony_BackWall$)/
const wallLevel = (name) => STOREY[name.match(/^Wall_([GU])_/)?.[1]] ?? 'upper'

// What one mesh of the model is to the game, other than a wall (buildWalls)
// or a window (its frame belongs to its wall, its pane is made in the frame).
function classify(name) {
  const group = GROUPS.find((g) => g.test.test(name))
  if (group) return { surface: group }

  // A room's floor: Floor_G_Living, Floor_U_KidsRoom… (a flat plane on the
  // storey's slab), each its own surface.
  const roomFloor = name.match(/^Floor_([GU])_(.+)$/)
  if (roomFloor) {
    const room = ROOM_BY_NAME[roomFloor[2]]
    return { surface: { id: name, kind: 'floor', label: `${room.label} floor`, areaId: room.id, level: room.level } }
  }
  // The storeys' slabs, under the room floors: what shows of them is outside
  // (the foundation's edge, the upper slab's edge and the canopy over the terrace).
  if (name === 'Floor_Ground_Slab') {
    return { surface: { id: name, kind: 'floor', label: 'Foundation', areaId: OUTSIDE_ID, level: 'ground' } }
  }
  if (name === 'Floor_Upper_Slab') {
    return { surface: { id: name, kind: 'floor', label: 'Canopy', areaId: OUTSIDE_ID, level: 'upper' } }
  }
  if (name === 'Roof') return { surface: { id: name, kind: 'floor', label: 'Roof', areaId: OUTSIDE_ID, level: 'roof' } }
  if (name === 'Terrace_Patio') {
    return { surface: { id: name, kind: 'floor', label: 'Terrace', areaId: OUTSIDE_ID, level: 'site' } }
  }
  return { scenery: true }
}

// The storey a piece of scenery belongs to, from how high it stands.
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
// their wall: drawn as scenery, they fold down with it. A window's frame is
// part of its wall; the window itself is its glass (Glass_… with the
// window's name), or, for a window without one, a pane made to fit in the
// frame.
const OPENING_GROUPS = [{ name: 'Door_Front', test: /^Door_Front_Frame_/ }]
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
  const cuts = {}
  const attached = {} // { [wall mesh name]: [scenery mesh names] }
  const wallOf = {} // { [opening mesh name]: wall mesh name }
  const panes = {} // { [window mesh name]: { min, max } }
  for (const opening of openings) {
    const centre = centreOf(opening)
    const wall = walls.find((w) => [0, 1, 2].every((i) => centre[i] >= w.min[i] - MARGIN && centre[i] <= w.max[i] + MARGIN))
    if (!wall) continue
    // Through the wall: across its thin side, past both faces. A window's
    // opening is its frame: its glass and a bar around it (the window's own
    // box also holds the sill, wider and lower than the frame, which would
    // leave a gap around it).
    const across = acrossOf(wall)
    const glass = opening.name.startsWith('Window_') && MESH[opening.name.replace(/^Window_/, 'Glass_')]
    const min = glass ? glass.min.map((v) => v - BAR) : [...opening.min]
    const max = glass ? glass.max.map((v) => v + BAR) : [...opening.max]
    min[across] = wall.min[across] - 0.1
    max[across] = wall.max[across] + 0.1
    ;(cuts[wall.name] ??= []).push({ min, max })
    for (const part of opening.parts) wallOf[part] = wall.name
    if (opening.name.startsWith('Window_')) panes[opening.name] = paneIn(opening, wall, across)
    else (attached[wall.name] ??= []).push(...opening.parts)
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

// A wall's thin side: 0 (it runs north–south) or 2 (east–west).
function acrossOf(wall) {
  return wall.max[0] - wall.min[0] < wall.max[2] - wall.min[2] ? 0 : 2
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
// A window's glass in the model (Window_G_East_Hall: Glass_G_East_Hall).
const glassOf = (window) => MESH[window.replace(/^Window_/, 'Glass_')] ?? null
const GLASS = new Set(Object.keys(openings.panes).map(glassOf).filter(Boolean).map((m) => m.name))
const paneName = (window) => glassOf(window)?.name ?? `${window}_Pane`
const paneBox = (window) => {
  const glass = glassOf(window)
  return glass ? { min: glass.min, max: glass.max } : openings.panes[window]
}
// The panes the model doesn't have (a window without glass), as boxes:
// { [mesh name]: { min, max } } (useHouseModel.js makes them).
export const PANES = Object.fromEntries(
  Object.entries(openings.panes)
    .filter(([window]) => !glassOf(window))
    .map(([window, box]) => [paneName(window), box]),
)
const ATTACHED_TO = Object.fromEntries(
  Object.entries(openings.attached).flatMap(([wall, names]) => names.map((name) => [name, wall])),
)

// Each wall's two sides, and who they belong to.
// A side is the wall's big face looking one way (its normal, [x, z]); it
// belongs to the room whose floor lies right in front of it. Nothing in
// front: the outside, for an outer wall; an inside wall's side always
// belongs to a room (the nearest one on that side: in front of it may be
// the stairwell).
// A wall whose sides run along more than one room (Wall_G_Inner_Hall_North:
// the office and the hall on one side, the living room and the kitchen on
// the other) is cut into pieces where the rooms' floors begin and end, so
// each piece's sides each face one space. A short stretch with nothing in
// front of it (a wall's end, inside the wall it meets) goes with its
// neighbour.
// The rest of a piece (its top, the sides of its openings), and its window
// frames, doors and curtains, go with a side that belongs to a room. Its two
// ends go with what they face: an end out in the open (a corner of the
// house) with the façade, an end inside another wall with the rest, an end
// facing into a room with that room: one of the piece's sides, or, for a
// room on neither side (Wall_G_Outer_Entrance_West is thicker than the hall
// wall it continues, so its end shows in the office), a side of its own,
// which joins the room's wall in that plane (the office's south wall).
//
// WALL_SIDES: { [wall mesh name]: { across, along, pieces: [{ key, range,
//   rest, ends: [start, end], sides: [{ key, normal, plane, axis }] }] } },
//   for useHouseModel.js (ends: the side key each end goes with; axis: the
//   axis a side's plane is across), which
// cuts the wall's mesh into its pieces (range: [from, to] along the wall),
// then each piece into its sides, named by their keys: a piece is the wall's
// name (one piece) or `${wall}~${n}`, a side `${piece}#${compass side}`
// (Wall_G_Outer_North_Kitchen#S).
const IN_FRONT = 0.2 // metres in front of a side where its room's floor is looked for
const END_STUB = 0.5 // metres: shorter stretches with nothing in front go with their neighbour
const END_PROBE = 0.05 // metres beyond a piece's end where what it faces is looked for (less than a thin wall)
function buildWalls() {
  const out = []
  for (const wall of MANIFEST.meshes.filter((m) => WALL_MESH.test(m.name))) {
    const level = wallLevel(wall.name)
    const inner = /_Inner_/.test(wall.name)
    const across = acrossOf(wall)
    const along = 2 - across
    const [start, end] = [wall.min[along], wall.max[along]]
    const faces = [1, -1].map((sign) => ({
      normal: across === 0 ? [sign, 0] : [0, sign],
      plane: sign > 0 ? wall.max[across] : wall.min[across],
      sign,
    }))
    const ownerAt = (face, t) => {
      const ahead = face.plane + face.sign * IN_FRONT
      const [x, z] = across === 0 ? [ahead, t] : [t, ahead]
      return roomAt(x, z, level)?.id ?? null
    }

    // Where the rooms' floors begin and end along the wall: the stretches
    // between, with who's in front of each side.
    const cuts = [
      ...new Set(
        ROOMS.filter((r) => r.level === level)
          .flatMap((r) => r.footprint.flat().map((corner) => corner[along === 0 ? 0 : 1]))
          .filter((v) => v > start + 0.01 && v < end - 0.01)
          .map((v) => Math.round(v * 1000) / 1000),
      ),
    ].sort((a, b) => a - b)
    const edges = [start, ...cuts, end]
    let stretches = edges.slice(1).map((to, i) => {
      const from = edges[i]
      const mid = (from + to) / 2
      return { range: [from, to], owners: faces.map((f) => ownerAt(f, mid)) }
    })
    // nothing in front of a short stretch: it goes with a neighbour (passed
    // on until it settles, for two short stretches in a row)
    for (let changed = true; changed; ) {
      changed = false
      for (const side of [0, 1]) {
        for (let i = 0; i < stretches.length; i++) {
          const s = stretches[i]
          if (s.owners[side] !== null || s.range[1] - s.range[0] >= END_STUB) continue
          const neighbour = [stretches[i - 1], stretches[i + 1]].find((n) => n && n.owners[side] !== null)
          if (neighbour) {
            s.owners[side] = neighbour.owners[side]
            changed = true
          }
        }
      }
    }
    // neighbours facing the same on both sides are one piece
    stretches = stretches.reduce((pieces, s) => {
      const last = pieces.at(-1)
      if (last && last.owners.every((o, i) => o === s.owners[i])) last.range[1] = s.range[1]
      else pieces.push({ range: [...s.range], owners: [...s.owners] })
      return pieces
    }, [])

    stretches.forEach((piece, i) => {
      const name = stretches.length > 1 ? `${wall.name}~${i + 1}` : wall.name
      const box = { min: [...wall.min], max: [...wall.max] }
      box.min[along] = piece.range[0]
      box.max[along] = piece.range[1]
      const sides = faces.map((face, f) => {
        let owner = piece.owners[f]
        if (owner === null && inner) owner = nearestRoomTowards(box, face.normal, level)?.id ?? null
        return { key: `${name}#${sideOf(face.normal)[0]}`, normal: face.normal, plane: face.plane, axis: across, owner: owner ?? OUTSIDE_ID }
      })
      const roomSide = sides.find((s) => s.owner !== OUTSIDE_ID) ?? sides[0]
      out.push({ name, mesh: wall.name, box, range: piece.range, level, across, along, sides, rest: roomSide.key })
    })
  }
  // What each end of a piece faces, just beyond it on the wall's centre line.
  const wallBoxes = MANIFEST.meshes.filter((m) => WALL_MESH.test(m.name))
  for (const piece of out) {
    const middle = (piece.box.min[piece.across] + piece.box.max[piece.across]) / 2
    piece.endSides = []
    piece.ends = [
      [piece.range[0], -1],
      [piece.range[1], 1],
    ].map(([at, dir]) => {
      const point = [0, 0]
      point[piece.across === 0 ? 0 : 1] = middle
      point[piece.along === 0 ? 0 : 1] = at + dir * END_PROBE
      const [x, z] = point
      const inWall = wallBoxes.some(
        (w) => wallLevel(w.name) === piece.level && x > w.min[0] - 0.01 && x < w.max[0] + 0.01 && z > w.min[2] - 0.01 && z < w.max[2] + 0.01,
      )
      if (inWall) return piece.rest
      const room = roomAt(x, z, piece.level)?.id ?? OUTSIDE_ID
      const side = piece.sides.find((s) => s.owner === room)
      if (side) return side.key
      if (room === OUTSIDE_ID) return piece.rest
      // a room on neither side: the end is a side of its own, in that room
      const normal = [0, 0]
      normal[piece.along === 0 ? 0 : 1] = dir
      const end = { key: `${piece.name}#${sideOf(normal)[0]}`, normal, plane: at, axis: piece.along, owner: room }
      piece.endSides.push(end)
      return end.key
    })
  }
  return out
}
function nearestRoomTowards(box, normal, level) {
  const [wx, , wz] = centreOf(box)
  const ahead = ROOMS.filter((r) => {
    const [rx, , rz] = centreOf(r.box)
    return r.level === level && (rx - wx) * normal[0] + (rz - wz) * normal[1] > 0
  })
  const distance = (r) => Math.hypot(centreOf(r.box)[0] - wx, centreOf(r.box)[2] - wz)
  return ahead.sort((a, b) => distance(a) - distance(b))[0]
}
const WALLS = buildWalls() // the pieces
export const WALL_SIDES = {}
for (const w of WALLS) {
  WALL_SIDES[w.mesh] ??= { across: w.across, along: w.along, pieces: [] }
  WALL_SIDES[w.mesh].pieces.push({
    key: w.name,
    range: w.range,
    rest: w.rest,
    ends: w.ends,
    sides: [...w.sides, ...w.endSides].map(({ key, normal, plane, axis }) => ({ key, normal, plane, axis })),
  })
}
// The piece of a wall that something stands in (by its centre).
function pieceAt(wallMesh, thing) {
  const pieces = WALLS.filter((w) => w.mesh === wallMesh)
  const t = centreOf(thing)[pieces[0].along]
  return pieces.find((p) => t >= p.range[0] && t <= p.range[1]) ?? pieces[0]
}

// How a wall folds down in the cutaway (Surface.jsx): towards its foot, and
// when depends on the room in focus and the camera; both sides of a piece
// fold together. { base, centre: [x, z], sides: [{ normal, owner }] }.
const foldOf = (wall) => ({
  base: wall.box.min[1],
  centre: [centreOf(wall.box)[0], centreOf(wall.box)[2]],
  sides: wall.sides.map(({ normal, owner }) => ({ normal, owner })),
})

// Each surface is an independently configurable element: one or more parts
// of the model.
//   id, roomId        the surface and the area (turn) it belongs to
//   kind              'wall' | 'floor' | 'window' (which materials fit, see
//                     fits in state/game.js)
//   label             "North wall", "Kitchen floor", "East façade", "Roof"…
//   level             the (lowest) storey it stands on (see LEVELS)
//   parts             what's drawn: [{ mesh, level, fold, attached }]
//                       mesh      a mesh of the model (a wall's side, a pane:
//                                 made by useHouseModel.js)
//                       level     its storey: hidden with the storeys above
//                                 the room in focus
//                       fold      how it folds (with its wall), or null
//                       attached  scenery drawn and folding with it (doors,
//                                 curtains, window frames are its own mesh)
//   box               its box in the world: { min, max }
//   side, rotationY   a wall: the side it's on (of its room; a façade: of the
//                     house), and the camera azimuth that looks straight at it
//   facade            a façade (the outside of the outer walls)
function buildSurfaces() {
  const surfaces = new Map()
  const scenery = []
  const add = (surface) => surfaces.set(surface.id, surface)

  for (const mesh of MANIFEST.meshes) {
    if (WALL_MESH.test(mesh.name) || /^Window_/.test(mesh.name) || GLASS.has(mesh.name) || ATTACHED_TO[mesh.name]) continue
    const { surface } = classify(mesh.name)
    if (!surface) {
      scenery.push({ name: mesh.name, level: levelAt(mesh.min[1]) })
      continue
    }
    const part = { mesh: mesh.name, level: surface.level, fold: null, attached: [] }
    const existing = surfaces.get(surface.id)
    if (existing) {
      existing.parts.push(part)
      existing.box = union([existing.box, mesh])
      continue
    }
    const { id, kind, label, areaId, level } = surface
    add({ id, roomId: areaId, kind, label, level, parts: [part], box: { min: mesh.min, max: mesh.max }, side: null, rotationY: null, facade: false })
  }

  // The walls' sides. A side's part carries its piece's fold; the side that
  // has the rest of the piece also has its window frames, doors and curtains.
  const windowsOf = (piece) =>
    Object.keys(openings.panes).filter((w) => openings.wallOf[w] === piece.mesh && pieceAt(piece.mesh, MESH[w]) === piece)
  const attachedTo = (piece) =>
    (openings.attached[piece.mesh] ?? []).filter((name) => pieceAt(piece.mesh, MESH[name]) === piece)
  const sideParts = WALLS.flatMap((wall) => {
    const fold = foldOf(wall)
    return [...wall.sides, ...wall.endSides].map((side) => {
      const withRest = side.key === wall.rest
      const extra = withRest ? windowsOf(wall) : []
      return {
        wall,
        side,
        parts: [side.key, ...extra].map((mesh) => ({
          mesh,
          level: wall.level,
          fold,
          attached: withRest && mesh === side.key ? attachedTo(wall) : [],
        })),
      }
    })
  })

  // A room's walls: its sides of walls, those in one plane that touch joined.
  // (`inPlane`: the way a side runs on the ground, along its plane.)
  const inPlane = (m) => (m.side.normal[0] !== 0 ? 2 : 0)
  const extent = (m) => [m.wall.box.min[inPlane(m)], m.wall.box.max[inPlane(m)]]
  const planeKey = ({ wall, side }) => `${side.owner}|${wall.level}|${side.normal.join()}|${side.plane.toFixed(2)}`
  const byPlane = new Map()
  for (const s of sideParts.filter((s) => s.side.owner !== OUTSIDE_ID)) {
    if (!byPlane.has(planeKey(s))) byPlane.set(planeKey(s), [])
    byPlane.get(planeKey(s)).push(s)
  }
  const roomWalls = []
  for (const members of byPlane.values()) {
    members.sort((a, b) => extent(a)[0] - extent(b)[0])
    let run = []
    for (const m of members) {
      const end = run.length ? Math.max(...run.map((r) => extent(r)[1])) : -Infinity
      if (run.length && extent(m)[0] > end + 0.05) {
        roomWalls.push(run)
        run = []
      }
      run.push(m)
    }
    roomWalls.push(run)
  }
  // Labelled by the side of the room they're on: "North wall", or "North
  // wall 1", "North wall 2" when a room has more on one side (west to east,
  // north to south).
  const length = (m) => extent(m)[1] - extent(m)[0]
  const named = roomWalls.map((run) => {
    const main = [...run].sort((a, b) => length(b) - length(a))[0]
    return { run, main, roomId: main.side.owner, side: OPPOSITE[sideOf(main.side.normal)] }
  })
  for (const w of named) {
    const same = named
      .filter((o) => o.roomId === w.roomId && o.side === w.side)
      .sort((a, b) => extent(a.main)[0] - extent(b.main)[0])
    const label = same.length > 1 ? `${w.side} wall ${same.indexOf(w) + 1}` : `${w.side} wall`
    add({
      id: w.main.side.key,
      roomId: w.roomId,
      kind: 'wall',
      label,
      level: w.main.wall.level,
      parts: w.run.flatMap((m) => m.parts),
      box: union(w.run.map((m) => m.wall.box)),
      side: w.side,
      rotationY: SIDES[w.side].rotationY,
      facade: false,
    })
  }

  // The façades: the outside sides, one per compass side of the house.
  const outside = sideParts.filter((s) => s.side.owner === OUTSIDE_ID)
  for (const side of Object.keys(SIDES)) {
    const members = outside.filter((s) => sideOf(s.side.normal) === side)
    if (!members.length) continue
    add({
      id: `Facade_${side}`,
      roomId: OUTSIDE_ID,
      kind: 'wall',
      label: `${side} façade`,
      level: members.map((m) => m.wall.level).sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b))[0],
      parts: members.flatMap((m) => m.parts),
      box: union(members.map((m) => m.wall.box)),
      side,
      rotationY: SIDES[OPPOSITE[side]].rotationY,
      facade: true,
    })
  }

  // The windows: the glass in each frame, in the room its wall's inside
  // belongs to, folding with that wall. A window takes any material
  // (plastic windows are fine, see fits in state/game.js).
  for (const window of Object.keys(openings.panes)) {
    const wall = pieceAt(openings.wallOf[window], MESH[window])
    const room = wall.sides.find((s) => s.key === wall.rest).owner
    const [, , rest] = window.match(/^Window_([GU])_(.+)$/) ?? [null, null, '']
    const parts = rest.split('_')
    const side = parts.find((p) => SIDES[p])
    const detail = parts.filter((p) => !SIDES[p] && !ROOM_BY_NAME[p]).map(words).join(', ')
    const label = `${side ?? ''} window`.trim() + (detail ? ` (${detail})` : '')
    add({
      id: window,
      roomId: room,
      kind: 'window',
      label: capitalised(label),
      level: wall.level,
      parts: [{ mesh: paneName(window), level: wall.level, fold: foldOf(wall), attached: [] }],
      box: paneBox(window),
      side: side ?? null,
      rotationY: side ? SIDES[side].rotationY : null,
      facade: false,
    })
  }

  return { surfaces: [...surfaces.values()], scenery }
}

const built = buildSurfaces()
export const SURFACES = built.surfaces
export const SURFACES_BY_ID = Object.fromEntries(SURFACES.map((s) => [s.id, s]))
// The meshes that aren't surfaces: { name, level }.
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

// The storey of the area in focus: null for the outside or no focus.
export const focusLevelOf = (focusAreaId) => AREAS_BY_ID[focusAreaId]?.level ?? null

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

// Each surface's own finish. The house starts as a blueprint: nothing filled in
// yet (null), the players fill it in room by room. Glass isn't in here: see
// DEFAULT_GLAZING.
export const DEFAULT_ROOM_CONFIG = Object.fromEntries(SURFACES.map((s) => [s.id, null]))

// Glass (a `through` material) is kept apart from the finishes, as
// { surfaceId: materialId }. On the model, glass simply fills that surface:
// a wall of glass. The finish underneath stays as it was.
export const DEFAULT_GLAZING = {}

// Two surfaces that are halves of the same wall: not used on the model (a
// wall's sides are separate surfaces, each with its own material).
export const overlaps = () => false

// Where glass on another half of the same wall opens a surface: never, see overlaps.
export const glassOpenings = () => ({})
