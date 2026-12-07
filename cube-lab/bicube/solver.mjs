import {
  bandages, createState, inverseMove, inversePermutation, legalMoves, moves,
  stickerAt, turn, validState,
} from './model.mjs';

// Each domino exhibits five stickers in a canonical right-handed order.
// Identically shaped pieces can be relabeled, but no orientation is thrown away.
const dominoSticker = bandages.slice(0, 7).map(([corner, edge]) => {
  const first = corner.findIndex((x, i) => x !== edge[i]);
  let second = (first + 1) % 3, third = (first + 2) % 3;
  if (corner[0] * corner[1] * corner[2] < 0) [second, third] = [third, second];
  const sticker = (pos, axis) => stickerAt.get(pos.join(',') + '|' +
    pos.map((x, i) => i === axis ? x : 0).join(','));
  return [sticker(corner, first), sticker(corner, second), sticker(corner, third),
    sticker(edge, second), sticker(edge, third)];
});

function coordinates(state) {
  const forward = inversePermutation(state);
  const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => {
    // Compare minimum *destination* corner sticker index; independent of which
    // domino currently occupies the corner, or what orientation it is in.
    const firstAt = d => Math.min(...dominoSticker[d].slice(0, 3).map(i => forward[i]));
    return firstAt(a) - firstAt(b);
  });
  const shape = Uint8Array.from(state);
  order.forEach((domino, slot) =>
    dominoSticker[domino].forEach((src, part) => { shape[forward[src]] = 54 + 5 * slot + part; }));
  return { key: String.fromCharCode(...shape), order };
}

const pack = order => order.reduce((acc, v, i) => acc | (v << (3 * i)), 0);
const permutations = [];
function generate(order, used) {
  if (order.length === 7) permutations.push(pack(order));
  else for (let i = 0; i < 7; i++) if (!(used & (1 << i))) {
    order.push(i); generate(order, used | (1 << i)); order.pop();
  }
}
generate([], 0);
const stride = permutations.length; // 7!; half the rankings per shape are unreachable.
const rank = new Int16Array(1 << 21).fill(-1);
permutations.forEach((key, i) => { rank[key] = i; });

const lookup = new Map(moves.map((move, i) => [move.label, i]));
const inverse = Uint8Array.from(moves, m => lookup.get(inverseMove(m).label));
export const REACHABLE = 1108800;
export const DIAMETER_HTM = 28;

function buildShapes(root, coords) {
  const shapes = [{ state: root, ...coords, edges: [] }];
  const shapeId = new Map([[coords.key, 0]]), reorders = new Map();
  for (const shape of shapes) {
    for (const move of legalMoves(shape.state)) {
      const state = shape.state.slice();
      turn(state, move);
      const coord = coordinates(state);
      let to = shapeId.get(coord.key);
      if (to === undefined) {
        to = shapes.length;
        shapeId.set(coord.key, to);
        shapes.push({ state, ...coord, edges: [] });
      }
      // Read the old label order in the new canonical slot order.
      const slots = coord.order.map(id => shape.order.indexOf(id));
      const key = pack(slots);
      let reorder = reorders.get(key);
      if (!reorder) {
        reorder = Uint16Array.from(permutations, order =>
          rank[slots.reduce((acc, from, i) => acc | (((order >>> (3 * from)) & 7) << (3 * i)), 0)]);
        reorders.set(key, reorder);
      }
      shape.edges.push({ to: to * stride, reorder, move: lookup.get(move.label) });
    }
  }
  return { shapeId, edges: shapes.map(shape => shape.edges) };
}

let cached;
function buildTable(report) {
  const root = createState(), coords = coordinates(root);
  const { shapeId, edges } = buildShapes(root, coords);
  const size = edges.length * stride;
  const distance = new Uint8Array(size).fill(255);
  const step = new Uint8Array(size);
  const queue = new Uint32Array(size);
  const rootId = rank[pack(coords.order)];
  queue[0] = rootId;
  distance[rootId] = 0;
  const histogram = [1];
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const id = queue[head], perm = id % stride, depth = distance[id] + 1;
    for (const edge of edges[(id - perm) / stride]) {
      const dest = edge.to + edge.reorder[perm];
      if (distance[dest] !== 255) continue;
      distance[dest] = depth;
      step[dest] = inverse[edge.move];
      histogram[depth] = (histogram[depth] || 0) + 1;
      queue[tail++] = dest;
    }
    if ((head & 16383) === 0) report?.({
      fraction: Math.min(.99, head / REACHABLE),
      status: 'Building optimal BiCube lookup',
    });
  }
  // These are independent published values and catch any geometry/state regression.
  if (shapeId.size !== 440 || tail !== REACHABLE || histogram.length !== DIAMETER_HTM + 1) {
    throw new Error('BiCube reachability table check failed.');
  }
  return { shapeId, edges, distance, step, histogram };
}

function table(report) {
  report?.({ fraction: 0, status: 'Preparing BiCube solver' });
  cached ??= buildTable(report);
  report?.({ fraction: 1, status: 'BiCube lookup ready' });
  return cached;
}

export function solveBiCube(state, report) {
  if (!validState(state)) throw new Error('Invalid BiCube sticker state.');
  const { shapeId, edges, distance, step } = table(report);
  const { key, order } = coordinates(state);
  const shape = shapeId.get(key);
  let perm = rank[pack(order)];
  if (shape === undefined || distance[shape * stride + perm] === 255) {
    throw new Error('This BiCube position cannot be reached by legal turns.');
  }
  const result = [];
  let id = shape * stride + perm;
  while (distance[id] > 0) {
    const { face, axis, side, turns, label } = moves[step[id]];
    result.push({ face, axis, side, turns, label });
    const edge = edges[(id - perm) / stride].find(edge => edge.move === step[id]);
    perm = edge.reorder[perm];
    id = edge.to + perm;
  }
  return result;
}

export const distanceHistogram = () => table().histogram.slice();
