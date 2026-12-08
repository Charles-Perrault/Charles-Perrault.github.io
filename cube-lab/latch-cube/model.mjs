import { Cube, faceCoordinates, parseMoves } from '../cube.mjs';

export const faceNames = 'URFDLB';
// The solved 6H ring: U/D marks are on L/R edges, R/L on F/B, F/B on U/D.
// U/R/F are clockwise, D/L/B counterclockwise in this product orientation.
const edgeStickers = [1, 3, 5, 7];
const markedHome = Uint8Array.from({ length: 54 }, (_, id) => {
  const face = Math.floor(id / 9), sticker = id % 9;
  return (face % 3 === 2 ? (sticker === 1 || sticker === 7) : (sticker === 3 || sticker === 5))
    ? (face < 3 ? 1 : 2) : 0;
});
export const home = () => Uint8Array.from({ length: 54 }, (_, i) => i);
export const isSolved = state => state.every((sticker, i) => sticker === i);
export const arrowAt = (state, face, index) => markedHome[state[face * 9 + index]];
export function arrowMask(state, face) {
  let mask = 0;
  for (const i of edgeStickers) mask |= arrowAt(state, face, i);
  return mask;
}

const signBit = direction => direction === 1 ? 1 : 2;
const canTurn = (mask, direction) => (mask & (3 ^ signBit(direction))) === 0;
export function legalQuarters(state) {
  const moves = [];
  for (let face = 0; face < 6; face++) {
    const mask = arrowMask(state, face);
    for (const direction of [1, -1]) if (canTurn(mask, direction)) moves.push({ face, direction });
  }
  return moves;
}

const pull = [];
for (const name of faceNames) {
  for (const suffix of ['', '2', "'"]) {
    const ids = home();
    const cube = new Cube(3, Array.from({ length: 6 }, (_, f) => ids.slice(f * 9, (f + 1) * 9)));
    cube.apply(parseMoves(name + suffix, 3)[0]);
    pull.push(ids.map(i => cube.stickerAt(Math.floor(i / 9), Math.floor(i % 9 / 3), i % 3)));
  }
}

export function applyQuarter(state, face, direction) {
  if (!Number.isInteger(face) || face < 0 || face >= 6 || (direction !== 1 && direction !== -1)) {
    throw new RangeError('Invalid Latch Cube quarter turn.');
  }
  if (!canTurn(arrowMask(state, face), direction)) throw new RangeError('Face is latched in that direction.');
  return pull[face * 3 + (direction === 1 ? 0 : 2)].map(i => state[i]);
}

// All arrows on the turning face stay on that face. Its mask is unchanged,
// so the inverse effect is either one reverse quarter or three legal quarters.
export function undoQuarter(after, face, direction) {
  return canTurn(arrowMask(after, face), -direction) ? [-direction] : [direction, direction, direction];
}

export function scramble(start, count = 50, random = Math.random) {
  const moves = [];
  let model = start, previous = -1;
  while (moves.length < count) {
    const legal = legalQuarters(model);
    const options = legal.filter(move => move.face !== previous);
    const pool = options.length ? options : legal;
    if (!pool.length) throw new Error('Fully latched position has no moves.');
    const move = pool[Math.floor(random() * pool.length)];
    moves.push(move);
    model = applyQuarter(model, move.face, move.direction);
    previous = move.face;
  }
  return moves;
}

// Each of the 12 edge cubies has exactly one arrow. Two bits per slot encode
// marked side and handedness; arrow assignment indexes a dense 2^24 space.
const byPosition = new Map();
for (const [face, { normal, row, col }] of faceCoordinates.entries()) for (const i of edgeStickers) {
  const r = Math.floor(i / 3) - 1, c = i % 3 - 1;
  const key = normal.map((val, k) => val + r * row[k] + c * col[k]).join();
  if (!byPosition.has(key)) byPosition.set(key, []);
  byPosition.get(key).push(face * 9 + i);
}
const edges = [...byPosition.values()];
const edgeOf = new Uint8Array(54);
const sideOf = new Uint8Array(54);
edges.forEach((ids, slot) => ids.forEach((id, side) => { edgeOf[id] = slot; sideOf[id] = side; }));

export function arrowKey(state) {
  let key = 0, anti = 0;
  for (const [slot, [a, b]] of edges.entries()) {
    const sa = markedHome[state[a]], sb = markedHome[state[b]];
    if (Boolean(sa) === Boolean(sb)) throw new Error('Each Latch Cube edge must have exactly one arrow.');
    if (sa === 2 || sb === 2) anti++;
    key |= ((sa ? 0 : 1) | (((sa || sb) - 1) << 1)) << (2 * slot);
  }
  if (anti !== 6) throw new Error('Latch Cube must have six arrows of each handedness.');
  return key;
}

const lowMask = (1 << 12) - 1;
let tables;
export function arrowTables() {
  if (tables) return tables;
  const lo = [], hi = [], masks = [];
  for (const p of pull) {
    const dest = new Uint8Array(12), flip = new Uint8Array(12);
    const push = p.map((_, i) => p.indexOf(i));
    for (let j = 0; j < 12; j++) {
      const target = push[edges[j][0]];
      dest[j] = edgeOf[target]; flip[j] = sideOf[target];
    }
    for (const [base, out] of [[0, lo], [6, hi]]) {
      out.push(Uint32Array.from({ length: 4096 }, (_, code) => {
        let next = 0;
        for (let j = 0; j < 6; j++) {
          next |= (((code >>> (2 * j)) & 3) ^ flip[base + j]) << (2 * dest[base + j]);
        }
        return next;
      }));
    }
  }
  for (const base of [0, 6]) {
    masks.push(Uint16Array.from({ length: 4096 }, (_, code) => {
      let mask = 0;
      for (let j = 0; j < 6; j++) {
        const bits = code >>> (2 * j) & 3;
        const id = edges[base + j][bits & 1];
        mask |= (1 << (bits >>> 1)) << (2 * Math.floor(id / 9));
      }
      return mask;
    }));
  }
  return tables = { lo, hi, masks };
}

let routing;
export function buildArrowRouting() {
  if (routing) return routing;
  const { lo, hi, masks } = arrowTables();
  const start = arrowKey(home());
  const parent = new Uint8Array(1 << 24);
  const queue = new Uint32Array(1 << 21);
  parent[start] = 255;
  queue[0] = start;
  let reached = 1;
  for (let pos = 0; pos < reached; pos++) {
    const key = queue[pos], a = key & lowMask, b = key >>> 12;
    const status = masks[0][a] | masks[1][b];
    for (let f = 0, turn = 0; f < 6; f++, turn += 3) {
      if ((status >>> (2 * f) & 3) === 3) continue;
      // All nonzero powers of a movable face are reachable via legal
      // quarters. Record the inverse power, then choose its direction at replay.
      for (let p = 0; p < 3; p++) {
        const t = turn + p, next = lo[t][a] | hi[t][b];
        if (parent[next]) continue;
        if (reached === queue.length) throw new Error('Unexpected number of reachable arrow layouts.');
        parent[next] = turn + 3 - p;
        queue[reached++] = next;
      }
    }
  }
  return routing = { parent, reached, start };
}

export function routeArrows(snapshot) {
  const { parent, reached, start } = buildArrowRouting();
  const moves = [];
  let state = snapshot, key = arrowKey(state);
  while (key !== start) {
    const step = parent[key] - 1;
    if (step < 0) throw new Error('Unreachable Latch Cube arrow layout.');
    const face = Math.floor(step / 3), amount = step % 3 + 1;
    const status = arrowMask(state, face);
    const direction = canTurn(status, 1) && (!canTurn(status, -1) || amount < 3) ? 1 : -1;
    for (let i = 0; i < (direction === 1 ? amount : 4 - amount); i++) {
      moves.push({ face, direction });
      state = applyQuarter(state, face, direction);
    }
    key = arrowKey(state);
  }
  return { moves, reached, state };
}
