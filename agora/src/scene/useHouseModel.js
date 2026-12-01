// The designer's house (config/room.js), loaded once: every mesh of the model
// (plus a pane in each window, which the model doesn't have)
// as a geometry in world space (moved onto the origin with MODEL_OFFSET),
// by its name. The model's own materials and UVs are dropped: a surface gets
// its material from the game, and texture coordinates in metres, projected
// from the side each face looks to (like the generated walls had), so a
// material's texture has the same real-world size everywhere.

// Walls get their window and door openings cut out here (OPENINGS in
// config/room.js): in the model most windows stand in solid wall. Then each
// wall is cut into its pieces and each piece into its sides (WALL_SIDES), so
// each side can have its own material: `${piece}#${compass side}`.

import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg'
import { MODEL_OFFSET, MODEL_URL, OPENINGS, PANES, WALL_SIDES } from '../config/room'
import { blueprintEdges } from './blueprintMaterial'

const cache = new WeakMap() // gltf scene → Map(name → geometry)

export function useHouseModel() {
  const { scene } = useGLTF(MODEL_URL)
  let geometries = cache.get(scene)
  if (!geometries) {
    geometries = bake(scene)
    cache.set(scene, geometries)
  }
  return geometries
}

useGLTF.preload(MODEL_URL)

function bake(scene) {
  scene.updateMatrixWorld(true)
  const offset = new THREE.Matrix4().makeTranslation(...MODEL_OFFSET)
  const geometries = new Map()
  scene.traverse((object) => {
    if (!object.isMesh) return
    let geometry = object.geometry.clone()
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(offset, object.matrixWorld))
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    if (OPENINGS[object.name]) geometry = cutOpenings(geometry, OPENINGS[object.name])
    if (WALL_SIDES[object.name]) {
      for (const [key, side] of wallSides(geometry, WALL_SIDES[object.name])) geometries.set(key, finish(side))
      geometry.dispose()
      return
    }
    geometries.set(object.name, finish(geometry))
  })
  // What the model doesn't have: a pane in every window's frame.
  for (const [name, { min, max }] of Object.entries(PANES)) geometries.set(name, finish(boxGeometry(min, max)))
  return geometries
}

function finish(geometry) {
  geometry.setAttribute('uv', boxUVs(geometry))
  geometry.computeBoundingBox()
  return geometry
}

// A wall's sides, piece by piece: Map(key → geometry). A piece is the wall
// between two points along it; its triangles go to the side they face, its
// two ends to the side room.js says (`ends`), the rest (top, the sides of
// openings) to the piece's `rest` side. Each
// side gets its share of the wall's outline (userData.outline): the lines in
// its plane, or for the `rest` side, the lines across the wall.
function wallSides(geometry, { across, along, pieces }) {
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  const outline = geometry.userData.outline ?? blueprintEdges(geometry)
  const out = new Map()
  for (const piece of pieces) {
    let part = geometry
    if (pieces.length > 1) {
      const lo = min.toArray().map((v) => v - 0.1)
      const hi = max.toArray().map((v) => v + 0.1)
      lo[along] = piece.range[0]
      hi[along] = piece.range[1]
      part = intersect(geometry, lo, hi)
    }
    const flat = part.index ? part.toNonIndexed() : part
    const position = flat.attributes.position
    const normal = flat.attributes.normal
    const buckets = new Map(piece.sides.map((s) => [s.key, { positions: [], normals: [] }]))
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    const n = new THREE.Vector3()
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i)
      b.fromBufferAttribute(position, i + 1)
      c.fromBufferAttribute(position, i + 2)
      n.subVectors(c, b).cross(a.clone().sub(b)).normalize()
      const facing = n.getComponent(across)
      const side = piece.sides.find((s) => s.axis === across && s.normal[across === 0 ? 0 : 1] * facing > 0.5)
      let key = side?.key ?? piece.rest
      if (!side && Math.abs(n.getComponent(along)) > 0.5) {
        // an end of the piece, or the side of an opening (somewhere between)
        const t = (a.getComponent(along) + b.getComponent(along) + c.getComponent(along)) / 3
        if (Math.abs(t - piece.range[0]) < 0.01) key = piece.ends[0]
        else if (Math.abs(t - piece.range[1]) < 0.01) key = piece.ends[1]
      }
      const bucket = buckets.get(key)
      for (let k = 0; k < 3; k++) {
        bucket.positions.push(position.getX(i + k), position.getY(i + k), position.getZ(i + k))
        bucket.normals.push(normal.getX(i + k), normal.getY(i + k), normal.getZ(i + k))
      }
    }
    // the outline: within the piece, in a side's plane or across the wall
    const lines = clipLines(outline, along, piece.range)
    for (const side of piece.sides) {
      const { positions, normals } = buckets.get(side.key)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
      const onPlane = (p) => Math.abs(p[side.axis] - side.plane) < 1e-3
      const onAnyPlane = (p) => piece.sides.some((s) => s.axis === across && Math.abs(p[across] - s.plane) < 1e-3)
      g.userData.outline = []
      for (let i = 0; i < lines.length; i += 2) {
        const [p, q] = [lines[i], lines[i + 1]]
        const mine = onPlane(p) && onPlane(q)
        const across_ = !(onAnyPlane(p) && onAnyPlane(q) && Math.abs(p[across] - q[across]) < 1e-3)
        if (mine || (side.key === piece.rest && across_)) g.userData.outline.push(p, q)
      }
      out.set(side.key, g)
    }
    if (flat !== part) flat.dispose()
    if (part !== geometry) part.dispose()
  }
  return out
}

// Line segments ([x, y, z] pairs) cut to a range along one axis.
function clipLines(points, axis, [from, to]) {
  const out = []
  for (let i = 0; i < points.length; i += 2) {
    const [p, q] = [points[i], points[i + 1]]
    const [lo, hi] = p[axis] <= q[axis] ? [p, q] : [q, p]
    if (hi[axis] < from - 1e-4 || lo[axis] > to + 1e-4) continue
    const at = (v) => {
      const span = hi[axis] - lo[axis]
      const t = span < 1e-9 ? 0 : (v - lo[axis]) / span
      return lo.map((c, k) => c + (hi[k] - c) * t)
    }
    out.push(lo[axis] < from ? at(from) : lo, hi[axis] > to ? at(to) : hi)
  }
  return out
}

// The part of a geometry inside a box.
function intersect(geometry, min, max) {
  const whole = new Brush(geometry)
  whole.updateMatrixWorld()
  const box = boxGeometry(min, max)
  const keep = new Brush(box)
  keep.updateMatrixWorld()
  const result = evaluator.evaluate(whole, keep, INTERSECTION).geometry
  box.dispose()
  return result
}

// The wall minus a box per opening.
// The cut leaves the wall's faces split up into slivers, which an outline
// taken from the cut wall would draw as stray diagonals. So the cut wall
// carries its own outline (userData.outline, line segments as [x, y, z]
// pairs): the uncut wall's edges plus each opening's box, trimmed to the
// wall's thickness.
const evaluator = new Evaluator()
evaluator.attributes = ['position', 'normal']
evaluator.useGroups = false
function cutOpenings(geometry, boxes) {
  geometry.computeBoundingBox()
  const { min: wallMin, max: wallMax } = geometry.boundingBox
  const outline = blueprintEdges(geometry)
  let wall = new Brush(geometry)
  wall.updateMatrixWorld()
  for (const { min, max } of boxes) {
    const box = boxGeometry(min, max)
    const hole = new Brush(box)
    hole.updateMatrixWorld()
    wall = evaluator.evaluate(wall, hole, SUBTRACTION)
    box.dispose()
    // the opening as drawn: no further than the wall's own faces
    const inWall = (v, i) => THREE.MathUtils.clamp(v, wallMin.getComponent(i), wallMax.getComponent(i))
    const drawn = boxGeometry(min.map(inWall), max.map(inWall))
    outline.push(...blueprintEdges(drawn))
    drawn.dispose()
  }
  geometry.dispose()
  wall.geometry.userData.outline = outline
  return wall.geometry
}

function boxGeometry(min, max) {
  const size = max.map((v, i) => v - min[i])
  const box = new THREE.BoxGeometry(...size)
  box.translate(...min.map((v, i) => v + size[i] / 2))
  return box
}

// UVs in metres: each vertex is projected onto the plane its face mostly
// faces (a wall's side: x/z by height, a floor: x by z).
function boxUVs(geometry) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))]
    const [u, v] = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y]
    uv[i * 2] = u
    uv[i * 2 + 1] = v
  }
  return new THREE.BufferAttribute(uv, 2)
}
