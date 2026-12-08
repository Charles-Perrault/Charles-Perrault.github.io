import { faceCoordinates } from '../cube.mjs';
import { applyQuarter, arrowAt, arrowKey, arrowMask, home, isSolved, routeArrows, scramble, undoQuarter } from './model.mjs';

const solved = home();
const wantedArrows = arrowKey(solved);
const run = (state, moves) => moves.reduce((s, m) => applyQuarter(s, m.face, m.direction), state);

const edgeSlots = [1, 2].map(mark => Array.from(solved).filter(i => arrowAt(solved, Math.floor(i / 9), i % 9) === mark));
const edgeIds = new Uint8Array(54).fill(255);
edgeSlots.forEach(slots => slots.forEach((id, i) => { edgeIds[id] = i; }));

const byCorner = new Map();
for (const [f, { normal, row, col }] of faceCoordinates.entries()) {
  for (const i of [0, 2, 6, 8]) {
    const r = Math.floor(i / 3) - 1, c = i % 3 - 1;
    const key = normal.map((v, k) => v + r * row[k] + c * col[k]).join();
    if (!byCorner.has(key)) byCorner.set(key, []);
    byCorner.get(key).push(f * 9 + i);
  }
}
const corners = [...byCorner.values()].map(ids => {
  const [a, b, c] = ids.map(id => faceCoordinates[Math.floor(id / 9)].normal);
  const det = a.reduce((sum, v, i) => sum + v * (b[(i + 1) % 3] * c[(i + 2) % 3] - b[(i + 2) % 3] * c[(i + 1) % 3]), 0);
  return det > 0 ? ids : [ids[0], ids[2], ids[1]];
});
const cornerIds = new Uint8Array(54).fill(255), cornerTwists = new Uint8Array(54);
corners.forEach((ids, slot) => ids.forEach((id, t) => { cornerIds[id] = slot; cornerTwists[id] = t; }));

const fact = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const pop = Uint8Array.from({ length: 256 }, (_, n) => n.toString(2).replaceAll('0', '').length);
function rank(permutation) {
  let key = 0, seen = 0;
  for (let i = 0; i < permutation.length; i++) {
    const id = permutation[i], bit = 1 << id;
    if (id >= permutation.length || (seen & bit)) throw new Error('Duplicate or misplaced Latch Cube piece.');
    key = key * (permutation.length - i) + id - pop[seen & (bit - 1)];
    seen |= bit;
  }
  return key;
}
function unrank(key, n) {
  const pool = Array.from({ length: n }, (_, i) => i);
  return Array.from({ length: n }, (_, i) => {
    const stride = fact[n - i - 1], id = Math.floor(key / stride);
    key %= stride;
    return pool.splice(id, 1)[0];
  });
}
const map6 = Array.from({ length: 720 }, (_, i) => unrank(i, 6));
const map8 = Array.from({ length: 40320 }, (_, i) => unrank(i, 8));
const edgePerm = state => edgeSlots.map(slots => slots.map(id => edgeIds[state[id]]));
const cornerPerm = state => corners.map(([id]) => cornerIds[state[id]]);
const edgeRank = state => {
  const [a, b] = edgePerm(state);
  return rank(a) * 720 + rank(b);
};
const cornerRank = state => rank(cornerPerm(state));
const twist = state => corners.map(([id]) => cornerTwists[state[id]]);
const pow3 = [1, 3, 9, 27, 81, 243, 729];
const twRank = v => pow3.reduce((sum, p, j) => sum + p * v[j], 0);

function inverseWord(moves) {
  const frames = [solved];
  for (const m of moves) frames.push(applyQuarter(frames.at(-1), m.face, m.direction));
  return moves.flatMap((_, index) => {
    const j = moves.length - 1 - index, { face, direction } = moves[j];
    return undoQuarter(frames[j + 1], face, direction).map(direction => ({ face, direction }));
  });
}
function compact(word, start = solved) {
  // Cancel or combine a face run without generating a forbidden reverse turn.
  let state = start;
  const out = [];
  for (let j = 0; j < word.length;) {
    const {face} = word[j];
    let signed = 0;
    while (word[j]?.face === face) {
      const s = word[j++].direction;
      signed += s;
    }
    const count = (signed % 4 + 4) % 4;
    const mask = arrowMask(state, face);
    if (mask === 3 && count) throw new Error('Latch Cube cancellation found a blocked face.');
    const sign = mask === 2 || (!mask && count === 3) ? -1 : 1;
    const n = sign === 1 ? count : (4 - count) % 4;
    for (let i = 0; i < n; i++) {
      out.push({ face, direction: sign });
      state = applyQuarter(state, face, sign);
    }
  }
  return { word: out, state };
}
function macro(moves) {
  const op = compact(moves);
  return { ...op, inverse: compact(inverseWord(op.word)).word };
}

function seeded() {
  let n = 9961;
  return () => ((n = Math.imul(1664525, n) + 1013904223 >>> 0) / 2 ** 32);
}
function shuffledOps(rng, ops, length) {
  const moves = [];
  for (let i = 0; i < length; i++) {
    const op = ops[Math.floor(rng() * ops.length)];
    moves.push(...(rng() < 0.5 ? op.word : op.inverse));
  }
  return moves;
}
const byLength = (a, b) => a.word.length + a.inverse.length - b.word.length - b.inverse.length;

function graph(total, ops, step) {
  if (ops.length >= 254) throw new Error('Too many Latch Cube generators.');
  const parent = new Uint32Array(total), via = new Uint8Array(total);
  const distance = new Uint16Array(total).fill(65535);
  const buckets = [[0]];
  via[0] = 255;
  distance[0] = 0;
  let count = 1;
  // Search backward by demonstrated legal quarter-turn count, not by macro
  // count. Forward and inverse macros can have different lengths.
  for (let cost = 0; cost < buckets.length; cost++) {
    const bucket = buckets[cost];
    if (!bucket) continue;
    buckets[cost] = undefined;
    for (const key of bucket) {
      if (distance[key] !== cost) continue;
      for (let k = 0; k < ops.length; k++) {
        const next = step(key, ops[k]), nextCost = cost + ops[k].inverse.length;
        if (distance[next] <= nextCost) continue;
        if (!via[next]) count++;
        distance[next] = nextCost;
        parent[next] = key;
        via[next] = 1 + k;
        (buckets[nextCost] ??= []).push(next);
      }
    }
  }
  return {
    count,
    back(key) {
      const word = [];
      while (key) {
        if (!via[key]) throw new Error('Unreachable Latch Cube color coordinate.');
        word.push(...ops[via[key] - 1].inverse);
        key = parent[key];
      }
      return word;
    },
  };
}
const transition = (all, perm) => Uint16Array.from(all, s => rank(perm.map(p => s[p])));

let tables;
function build() {
  if (tables) return tables;
  const rng = seeded(), canonical = [], seen = new Set();
  const append = (list, moves) => {
    const op = macro(moves);
    const id = op.state.join();
    if (!op.word.length || seen.has(id)) return;
    if (arrowKey(op.state) !== wantedArrows) throw new Error('Generated a non-stabilizing Latch Cube macro.');
    seen.add(id);
    list.push(op);
  };
  // Any real move path from solved followed by exact arrow restoration is a
  // loop in the arrow graph. Only its permutation of physical stickers remains.
  for (let i = 0; i < 420; i++) {
    const outward = scramble(solved, 3 + i % 11, rng);
    append(canonical, [...outward, ...routeArrows(run(solved, outward)).moves]);
  }
  canonical.sort(byLength);
  const edgeOps = [], edgeSeen = new Set([0]);
  for (const op of canonical) {
    const key = edgeRank(op.state);
    if (edgeSeen.has(key)) continue;
    edgeSeen.add(key);
    const [a, b] = edgePerm(op.state);
    edgeOps.push({ ...op, a: transition(map6, a), b: transition(map6, b) });
    if (edgeOps.length === 48) break;
  }
  let edgeTable;
  for (let n = 24; n <= 48; n += 8) {
    edgeTable = graph(518400, edgeOps.slice(0, n), (key, op) => op.a[Math.floor(key / 720)] * 720 + op.b[key % 720]);
    if (edgeTable.count === 518400) break;
  }
  if (edgeTable.count !== 518400) throw new Error('Incomplete Latch Cube edge generators: ' + edgeTable.count);

  // Apply the same loop construction one coordinate deeper: restore edges,
  // leaving a move sequence that permutes or twists only corners.
  function relators(ops, keyOf, appendNew, width = 30) {
    // Short, different words reaching the same projected state give cheap
    // stabilizer generators without disturbing any earlier solved coordinate.
    const reps = new Map([[0, { word: [], inverse: [], state: solved }]]);
    for (const op of ops) {
      const key = keyOf(op.state), past = reps.get(key);
      if (!past || op.inverse.length < past.inverse.length) reps.set(key, op);
    }
    const shortest = ops.slice(0, width);
    for (const first of shortest) for (const second of shortest) {
      const word = [...first.word, ...second.word];
      const composed = run(first.state, second.word), id = keyOf(composed), past = reps.get(id);
      if (past) appendNew([...word, ...past.inverse]);
      else if (word.length <= 90) reps.set(id, { word, inverse: [...second.inverse, ...first.inverse] });
    }
  }
  const cornerOps = [];
  seen.clear();
  relators(canonical, edgeRank, word => append(cornerOps, word));
  for (const op of canonical) append(cornerOps, [...op.word, ...edgeTable.back(edgeRank(op.state))]);
  cornerOps.sort(byLength);
  const cornerMoves = [], cornerSeen = new Set([0]);
  for (const op of cornerOps) {
    const key = cornerRank(op.state);
    if (cornerSeen.has(key)) continue;
    cornerSeen.add(key);
    cornerMoves.push({ ...op, p: transition(map8, cornerPerm(op.state)) });
    if (cornerMoves.length === 32) break;
  }
  let cornerTable;
  for (let n = 16; n <= 32; n += 4) {
    cornerTable = graph(40320, cornerMoves.slice(0, n), (key, op) => op.p[key]);
    if (cornerTable.count === 20160) break;
  }
  if (cornerTable.count !== 20160) throw new Error('Incomplete Latch Cube corner generators: ' + cornerTable.count);

  const twistOps = [];
  seen.clear();
  relators(cornerOps, cornerRank, word => append(twistOps, word));
  for (const op of cornerOps) append(twistOps, [...op.word, ...cornerTable.back(cornerRank(op.state))]);
  for (let i = 0; i < 32; i++) {
    const word = shuffledOps(rng, cornerOps, 2);
    const state = run(solved, word);
    append(twistOps, [...word, ...cornerTable.back(cornerRank(state))]);
  }
  twistOps.sort(byLength);
  const twistTable = graph(2187, twistOps.slice(0, 80).map(op => ({ ...op, t: twist(op.state) })), (k, op) => {
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += (Math.floor(k / pow3[i]) % 3 + op.t[i]) % 3 * pow3[i];
    return sum;
  });
  if (twistTable.count !== 2187) throw new Error('Incomplete Latch Cube corner orientations: ' + twistTable.count);
  return tables = { edgeTable, cornerTable, twistTable };
}

export function planLatch(snapshot, progress = () => {}) {
  if (!snapshot || snapshot.length !== 54 || Array.from(snapshot).some(id => !Number.isInteger(id) || id < 0 || id >= 54)) {
    throw new Error('Invalid Latch Cube sticker snapshot.');
  }
  const state0 = Uint8Array.from(snapshot);
  if (state0.length !== 54 || new Set(state0).size !== 54 || state0.some(id => id >= 54)) {
    throw new Error('Invalid Latch Cube sticker snapshot.');
  }
  progress(0, "Restoring arrow pattern");
  const { state, moves } = routeArrows(state0);
  progress(.25, "Building piece-move tables");
  const { edgeTable, cornerTable, twistTable } = build();
  progress(.5, "Positioning edges");
  const edges = edgeTable.back(edgeRank(state));
  const state1 = run(state, edges);
  progress(.75, "Positioning and twisting corners");
  const place = cornerTable.back(cornerRank(state1));
  const state2 = run(state1, place);
  const twists = twistTable.back(twRank(twist(state2)));
  if (!isSolved(run(state2, twists))) throw new Error('Latch Cube plan failed legal replay.');
  const planned = compact([...moves, ...edges, ...place, ...twists], state0);
  if (!isSolved(planned.state)) throw new Error('Latch Cube turn cancellation failed legal replay.');
  progress(1, "Verified legal solution");
  return { moves: planned.word,
    coverage: { edgeAssignments: edgeTable.count, cornerPermutations: cornerTable.count, twistRank: 7 } };
}
