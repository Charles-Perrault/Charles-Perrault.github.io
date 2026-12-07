import { faces, Octahedron } from '../fto/puzzle.mjs';

// The layer-2 Octahedron has the Diamond's exact four bisecting cuts.
// Jaap Scherphuis: https://www.jaapsch.net/puzzles/diamond.htm
const SLOT_COUNT = 32;
const STATE_COUNT = 138_240;
const FACE_CENTER = 1;
const key = state => String.fromCharCode(...state);
const apply = (state, map) => map.map(i => state[i]);
const home = new Octahedron(2).state;

function stickerMap(axis, direction) {
  const puzzle = new Octahedron(2);
  puzzle.state.set(puzzle.state.map((_, i) => i));
  puzzle.turn(axis, 1, direction);
  return puzzle.state;
}
const moves = faces.flatMap((_, axis) => [1, -1].map(direction => ({
  axis, layer: 1, direction, map: stickerMap(axis, direction),
})));
const fixed = faces.flatMap(({ signs }, axis) => signs.reduce((a, b) => a * b, 1) === 1 ? [axis] : []);
const generators = fixed.flatMap(axis => [2 * axis, 2 * axis + 1]);

// Turning one half and the opposite half in opposite notation rotates the
// entire puzzle. Any input's four fixed center colors determine this frame.
function orientationGroup() {
  const identity = Uint8Array.from(home, (_, i) => i);
  const frames = new Map([[key(identity), identity]]);
  for (const frame of frames.values()) for (const axis of fixed) {
    const opposite = faces.findIndex(({ signs }) => signs.every((s, i) => s === -faces[axis].signs[i]));
    const next = apply(apply(frame, moves[2 * axis].map), moves[2 * opposite + 1].map);
    if (!frames.has(key(next))) frames.set(key(next), next);
  }
  if (frames.size !== 12) throw new Error('Diamond orientation group does not match the 120° geometry.');
  return [...frames.values()];
}
const frames = orientationGroup();

let prepared;
function buildTable(report) {
  const solved = key(home), parents = new Map([[solved, -1]]);
  const queue = new Uint8Array(STATE_COUNT * SLOT_COUNT), distances = new Uint8Array(STATE_COUNT);
  const histogram = [1];
  queue.set(home);
  let read = 0, write = 1;
  while (read < write) {
    const state = queue.subarray(SLOT_COUNT * read, SLOT_COUNT * (read + 1));
    const depth = distances[read] + 1;
    for (const index of generators) {
      const next = apply(state, moves[index].map), id = key(next);
      if (parents.has(id)) continue;
      if (write === STATE_COUNT) throw new Error('Diamond reached more positions than its physical model permits.');
      parents.set(id, index ^ 1);
      queue.set(next, SLOT_COUNT * write);
      distances[write++] = depth;
      histogram[depth] = (histogram[depth] ?? 0) + 1;
    }
    if ((++read & 4095) === 0) report?.({ fraction: .99 * read / STATE_COUNT, status: 'Building the shortest-solution table' });
  }
  if (write !== STATE_COUNT) throw new Error('Diamond position table is incomplete.');
  return { parents, histogram };
}
export function diamondStatistics() {
  const { parents, histogram } = prepared ??= buildTable();
  return { positions: parents.size, maximum: histogram.length - 1, histogram: histogram.slice() };
}
export function solveDiamond(input, report) {
  if (!(Array.isArray(input) || ArrayBuffer.isView(input)) || input.length !== SLOT_COUNT ||
      !Array.from(input).every(v => Number.isInteger(v) && v >= 0 && v < 8)) {
    throw new Error('Invalid Skewb Diamond facelets.');
  }
  const state = Uint8Array.from(input);
  const frame = frames.find(map => fixed.every(axis => state[map[axis * 4 + FACE_CENTER]] === axis));
  if (!frame) throw new Error('Skewb Diamond fixed centers are not in a reachable orientation.');
  let current = apply(state, frame), id = key(current);
  if (id === key(home)) return [];
  const { parents } = prepared ??= buildTable(report);
  const solution = [];
  while (true) {
    const index = parents.get(id);
    if (index === undefined) throw new Error('This Skewb Diamond position is not reachable.');
    if (index === -1) break;
    const { axis, layer, direction, map } = moves[index];
    // Undo the frame for each axis instead of adding artificial rotations.
    solution.push({ axis: Math.floor(frame[axis * 4 + FACE_CENTER] / 4), layer, direction });
    current = apply(current, map);
    id = key(current);
  }
  const check = new Octahedron(2);
  check.state.set(state);
  for (const { axis, layer, direction } of solution) check.turn(axis, layer, direction);
  if (!check.solved) throw new Error('The Skewb Diamond plan did not replay to solved.');
  report?.({ fraction: 1, status: 'Solution verified' });
  return solution;
}
