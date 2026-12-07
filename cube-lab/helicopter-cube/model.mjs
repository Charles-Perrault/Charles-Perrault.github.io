// Original Helicopter Cube: straight cuts, corners + unsplit triangular centers.
// Geometry follows the half-spaces x±y=±1, x±z=±1, y±z=±1 through adjacent
// face centers. See https://www.jaapsch.net/puzzles/helicopter.htm.
import { add, cross, dot, scale, rotate, edges, sides } from '../curvy-copter-plus/puzzle.mjs';
export { add, cross, dot, scale, rotate, edges, sides };

export const jumbleAngle = Math.acos(1 / 3);
export const stops = [0, jumbleAngle, Math.PI - jumbleAngle, Math.PI, Math.PI + jumbleAngle, 2 * Math.PI - jumbleAngle];
const epsilon = 1e-7;
const tau = 2 * Math.PI;
const cut = Math.SQRT1_2;
const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const normalAngle = angle => ((angle + 3 * Math.PI) % tau) - Math.PI;
const matches = (from, to) => Math.abs(Math.sin((from - to) / 2)) < epsilon;
export const transform = (p, pose) => add(add(scale(pose[0], p[0]), scale(pose[1], p[1])), scale(pose[2], p[2]));
const keyOf = (kind, face, neighbors) => [kind, face, ...neighbors.slice().sort((a, b) => a - b)].join(':');

export const tiles = [];
export const parts = [];
const byPiece = new Map();
function tile(kind, face, neighbors, moving, polygon) {
  const key = [kind, ...(kind === 'corner' ? [face, ...neighbors].sort((a, b) => a - b) : [face, ...neighbors])].join(':');
  let part = byPiece.get(key);
  if (part === undefined) {
    byPiece.set(key, part = parts.length);
    parts.push({ kind, moving, ids: [] });
  }
  parts[part].ids.push(tiles.length);
  const anchor = scale(polygon.reduce(add), 1 / polygon.length);
  tiles.push({ kind, face, neighbors, moving, polygon, part, anchor, key: keyOf(kind, face, neighbors) });
}
for (const [f, side] of sides.entries()) {
  const neighbors = sides.flatMap(({axis}, i) => dot(side.axis, axis) === 0 ? [i] : []);
  for (const a of neighbors) for (const b of neighbors) {
    if (b <= a || dot(sides[a].axis, sides[b].axis) !== 0) continue;
    const around = edges.flatMap((item, i) => item.faces.every(x => [f, a, b].includes(x)) ? [i] : []);
    const onFace = around.filter(i => edges[i].faces.includes(f));
    const point = ([x, y]) => add(side.axis, add(scale(sides[a].axis, x), scale(sides[b].axis, y)));
    tile('corner', f, [a, b], around, [[1, 1], [1, 0], [0, 1]].map(point));
    tile('center', f, [a, b], onFace, [[0, 0], [0, 1], [1, 0]].map(point));
  }
}

// Exact convex-part vertices, obtained from all triples of bounding planes.
// A cut is blocked precisely when it slices through a modeled solid.
function solidGeometry(moving) {
  const planes = [...sides.map(({axis}) => [axis, 1]), ...edges.map(({axis}, i) =>
    moving.includes(i) ? [scale(axis, -1), -cut] : [axis, cut])];
  const found = new Map();
  for (const [i, [a, u]] of planes.entries()) for (let j = i + 1; j < planes.length; j++) {
    const [b, v] = planes[j];
    for (let k = j + 1; k < planes.length; k++) {
      const [c, w] = planes[k];
      const determinant = dot(a, cross(b, c));
      if (Math.abs(determinant) < epsilon) continue;
      const p = scale(add(add(scale(cross(b, c), u), scale(cross(c, a), v)), scale(cross(a, b), w)), 1 / determinant);
      if (planes.some(([axis, distance]) => dot(axis, p) > distance + epsilon)) continue;
      found.set(p.map(x => Math.round(x * 1e8)).join(','), p.map(x => Math.round(x * 1e8) / 1e8));
    }
  }
  const vertices = [...found.values()];
  const walls = planes.slice(6).flatMap(([normal, distance]) => {
    const polygon = vertices.filter(point => Math.abs(dot(normal, point) - distance) < epsilon);
    if (polygon.length < 3) return [];
    const center = scale(polygon.reduce(add), 1 / polygon.length);
    const u = add(polygon[0], scale(center, -1)), v = cross(normal, u);
    polygon.sort((a,b) => {
      const aa = add(a, scale(center, -1)), bb = add(b, scale(center, -1));
      return Math.atan2(dot(aa,v), dot(aa,u)) - Math.atan2(dot(bb,v), dot(bb,u));
    });
    return [{normal, polygon}];
  });
  return {vertices, walls};
}
for (const part of parts) {
  Object.assign(part, solidGeometry(part.moving));
  if (part.vertices.length < 4) throw new Error('Could not construct a Helicopter Cube piece.');
}

export const solved = Uint8Array.from(tiles, tile => tile.face);
export const identity = Uint8Array.from(tiles, (_, i) => i);
const byKey = new Map(tiles.map(({key}, i) => [key, i]));
export const action = edges.map(({axis}, edge) => {
  const toFace = sides.map(({axis: normal}) =>
    sides.findIndex(side => dot(rotate(normal, axis, Math.PI), side.axis) > 1 - epsilon));
  return Uint8Array.from(tiles, ({kind, moving, face, neighbors}, id) => {
    if (!moving.includes(edge)) return id;
    const target = byKey.get(keyOf(kind, toFace[face], neighbors.map(i => toFace[i])));
    if (target === undefined) throw new Error('Original half turn did not map a sticker.');
    return target;
  });
});
export const turn = (state, edge) => action[edge].map(i => state[i]);
export const replay = (state, word) => word.reduce(turn, state);
export const isSolved = state => !!state && solved.every((color, i) => state[i] === color);

const poseCuts = new WeakMap(), poseTransitions = new WeakMap();
const posePool = new Map();
const snap = x => Math.round(x * 1e10) / 1e10;
function intern(pose) {
  const key = pose.flat().map(x => Math.round(x * 1e8)).join(',');
  const prior = posePool.get(key);
  if (prior) return prior;
  if (posePool.size < 2048) posePool.set(key, pose);
  return pose;
}

export function cubePoses() {
  return { poses: parts.map(() => basis), rotors: new Uint8Array(edges.length) };
}

export function edgeCut({poses}, edge) {
  if (!Number.isInteger(edge) || !edges[edge]) return null;
  const world = edges[edge].axis;
  const capture = [];
  for (const [i, {vertices}] of parts.entries()) {
    const pose = poses[i];
    let byPart = poseCuts.get(pose);
    if (!byPart) poseCuts.set(pose, byPart = []);
    const cached = byPart[i] ??= new Int8Array(edges.length).fill(-2);
    let side = cached[edge];
    if (side === -2) {
      const local = pose.map(v => dot(v, world));
      let low = false, high = false;
      for (const vertex of vertices) {
        const offset = dot(local, vertex) - cut;
        if (offset < -epsilon) low = true;
        if (offset > epsilon) high = true;
      }
      side = cached[edge] = low && high ? -1 : Number(high);
    }
    if (side < 0) return null;
    if (side) capture.push(i);
  }
  return capture.length ? capture : null;
}

export function optionsAt(state, edge) {
  const capture = edgeCut(state, edge);
  if (!capture) return [];
  const from = state.rotors[edge];
  return stops.flatMap((stop, to) => to === from ? [] :
    [{edge, angle: normalAngle(stop - stops[from]), to, capture}]);
}

export function applyPose(state, command) {
  const {edge, angle, to, capture} = command;
  const rotors = state.rotors.slice();
  rotors[edge] = to;
  const commandKey = edge * 100000000 + Math.round(angle * 1e7);
  const poses = state.poses.map((pose, i) => {
    if (!capture.includes(i)) return pose;
    let row = poseTransitions.get(pose);
    if (!row) poseTransitions.set(pose, row = new Map());
    if (!row.has(commandKey)) row.set(commandKey, intern(pose.map(v => rotate(v, edges[edge].axis, angle).map(snap))));
    return row.get(commandKey);
  });
  return {poses, rotors};
}

export function legalMove(state, {edge, angle, to}) {
  return optionsAt(state, edge).find(candidate =>
    to !== undefined ? candidate.to === to : matches(candidate.angle, angle));
}
export const move = (state, command) => {
  const prepared = legalMove(state, command);
  if (!prepared) throw new Error('Blocked Helicopter Cube turn.');
  return applyPose(state, prepared);
};

const round = x => Math.round(x * 1e5);
const slotKey = (kind, face, anchor) => [kind, face, ...anchor.map(round)].join(':');
const byAnchor = new Map(tiles.map(({kind, face, anchor}, id) => [slotKey(kind, face, anchor), id]));
export function cubeSlots(state) {
  const {poses, rotors} = state;
  if (rotors.some(stop => stop !== 0 && stop !== 3)) return null;
  const ids = tiles.map(({kind, face, anchor, part}) => {
    const pose = poses[part];
    const normal = transform(sides[face].axis, pose);
    const target = sides.findIndex(side => dot(normal, side.axis) > 1 - epsilon);
    if (target < 0) return -1;
    return byAnchor.get(slotKey(kind, target, transform(anchor, pose))) ?? -1;
  });
  return ids.includes(-1) || new Set(ids).size !== ids.length ? null : ids;
}

export function colorsAtSlots(state) {
  const slots = cubeSlots(state);
  if (!slots) return null;
  const colors = solved.slice();
  slots.forEach((target, source) => { colors[target] = solved[source]; });
  return colors;
}

export const commandOf = ({edge, angle}) => ({edge, angle});
export function scramble(state, length, random = Math.random, jumbling = false) {
  if (!jumbling && !cubeSlots(state)) throw new Error('A jumbled position needs jumbling moves.');
  const word = [];
  for (let i = 0; i < length; i++) {
    let legal = edges.flatMap((_, edge) => optionsAt(state, edge)
      .filter(option => jumbling || Math.abs(Math.cos(option.angle / 2)) < epsilon));
    const alternate = legal.filter(({edge}) => edge !== word.at(-1)?.edge);
    if (alternate.length) legal = alternate;
    if (!legal.length) break;
    const item = legal[Math.floor(random() * legal.length)];
    word.push(commandOf(item));
    state = applyPose(state, item);
  }
  return word;
}
