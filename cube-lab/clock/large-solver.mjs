// Short solutions for the n×n Clock (n ≥ 4).
//
// A wheel turn moves every dial touched by the 8-connected region of
// same-side pins that contains the wheel's corner pin. Seen from the dials,
// a turn covers the whole face except some "skipped" dials, whose four
// surrounding pins are all left out of the region. One side is solved with a
// fixed number of turns (16 per side for n >= 5, independent of n): every turn gets an
// amount, every dial gets the subset of turns that skip it (its "code"), and
// the dial ends up moved by sum(amounts) - sum(code).
//
// Connectivity is guaranteed by construction. Each turn belongs to one of
// four classes; class s keeps every fourth pin row (s, s+4, ...) fully in the
// region ("spines"). Spines cover their two dial rows, so a turn may only skip
// dials in the remaining rows. Every other dial row sits next to a pin row
// that touches a spine, and that pin is in the region as soon as the dial and
// its row neighbour are both turned. So the only rules are, per turn and dial
// row: no turned dial may stand alone between skipped dials (or the edge);
// near the top/bottom edge a dial further from the spines must skip whatever
// its inner neighbour skips; a few dials stay turned to keep spines bridged
// and the wheel pin in the region. Each row is then an independent small
// dynamic programme over columns, which is fast and almost never fails.
//
// Every turn is checked to cover exactly the planned dials; anything left
// (normally nothing) goes to the anchored-rectangle solver, and the result is
// never longer than the rectangle solution.

import { solveLargeClock as rectangleSolve, largeClockPins } from './puzzle.mjs?v=5';

const mod12 = value => (value % 12 + 12) % 12;

function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const geometryCache = new Map();
function geometry(n) {
  let g = geometryCache.get(n);
  if (g) return g;
  const N = n * n, W = n - 1, P = W * W;
  const pinDials = new Int32Array(4 * P);
  const pinNear = new Int32Array(8 * P).fill(-1);
  for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) {
    const p = i * W + j;
    pinDials.set([i * n + j, i * n + j + 1, (i + 1) * n + j, (i + 1) * n + j + 1], 4 * p);
    let k = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const ii = i + di, jj = j + dj;
      if ((di || dj) && ii >= 0 && jj >= 0 && ii < W && jj < W) pinNear[8 * p + k++] = ii * W + jj;
    }
  }
  g = { n, N, W, P, pinDials, pinNear, corners: [0, W - 1, P - W, P - 1] };
  geometryCache.set(n, g);
  return g;
}

// Row roles for a class whose spine pin rows are `spines`.
//   'covered'  - every dial of the row is turned.
//   'free'     - the row may skip; its support pin row touches a spine.
//   'chain'    - like free, but each dial must skip whatever the dial in row
//                `link` (one row closer to the spines) skips.
function classRows(n, spines) {
  const W = n - 1, isSpine = new Uint8Array(W + 2);
  for (const r of spines) isSpine[r] = 1;
  const first = spines[0], last = spines[spines.length - 1];
  const rows = [];
  for (let x = 0; x < n; x++) {
    if (isSpine[x] && x < W || x > 0 && isSpine[x - 1]) rows.push({ role: 'covered' });
    else if (x >= 2 && isSpine[x - 2] || x + 1 < W && isSpine[x + 1]) rows.push({ role: 'free' });
    else if (x < first) rows.push({ role: 'chain', link: x + 1 });
    else if (x > last + 1) rows.push({ role: 'chain', link: x - 1 });
    else return null; // gap too wide (never happens with period 4)
  }
  // Gaps between spines that need a bridge column: the skippable rows inside.
  const gaps = [];
  for (let k = 1; k < spines.length; k++) {
    const a = spines[k - 1], b = spines[k];
    if (b - a >= 3) gaps.push(Array.from({ length: b - a - 2 }, (_, i) => a + 2 + i));
  }
  // Wheel: a corner pin on a spine; otherwise (null) the planner keeps the two
  // edge dials next to some corner pin turned, which keeps that pin and the
  // chain below it in the region.
  const wheel = isSpine[0] ? 0 : isSpine[W - 1] ? 2 : null;
  // Corner pins on the side with the shorter chain are cheaper to keep free.
  const chains = rows.map((row, x) => row.role === 'chain' ? (x < first ? -1 : 1) : 0);
  const top = chains.filter(v => v < 0).length, bottom = chains.filter(v => v > 0).length;
  const sides = top < bottom ? [0] : bottom < top ? [2] : [0, 2];
  return { rows, gaps, wheel, sides };
}

function classesFor(n, sizes) {
  const W = n - 1, classes = [];
  for (let s = 0; s < 4; s++) {
    const spines = [];
    for (let r = s; r < W; r += 4) spines.push(r);
    if (!spines.length || !sizes[s]?.length) continue;
    const info = classRows(n, spines);
    if (info) classes.push({ s, spines, amounts: sizes[s], ...info });
  }
  return classes;
}

const popcount = mask => { let c = 0; while (mask) { mask &= mask - 1; c++; } return c; };


// Plan codes for one side. Returns { code, moves: [{amount, wheel}] }, null
// when the plan is impossible, or { retry: true } after adding forbidden
// (dial, turn) pairs to `extra` that a new attempt must respect.
function planCodes(g, target, config, rng, maxCode = 3, beam = 400, extra = new Int32Array(g.N)) {
  const { n, N } = g;
  const classes = classesFor(n, config);
  const moves = [];
  for (const cls of classes) for (const amount of cls.amounts) moves.push({ amount, cls });
  const K = moves.length;
  if (K > 24) return null;
  const total = moves.reduce((a, m) => a + m.amount, 0);

  // Per row: mask of moves it may skip; per dial: forbidden moves.
  const rowMask = new Int32Array(n);
  const forbid = Int32Array.from(extra);
  const supersetOf = Array.from({ length: n }, () => []); // [row, mask]: code(x) ⊇ code(row) & mask
  moves.forEach((move, k) => {
    const bit = 1 << k;
    move.cls.rows.forEach((row, x) => {
      if (row.role === 'covered') return;
      rowMask[x] |= bit;
      if (row.role === 'chain') supersetOf[x].push([row.link, bit]);
    });
  });
  // Wheels of turns without a spine on an edge row: keep the two edge dials
  // next to a corner pin turned.
  const shift = Math.floor(rng() * 4);
  moves.forEach((move, k) => {
    if (move.cls.wheel !== null) return;
    const { sides } = move.cls;
    const i = sides[(k + shift >> 1) % sides.length] + (k + shift) % 2;
    move.corner = i;
    const d = (i & 2 ? n - 1 : 0) * n + (i & 1 ? n - 2 : 0);
    forbid[d] |= 1 << k; forbid[d + 1] |= 1 << k;
  });
  // A forbidden skip in a chained row forbids it in the row it is chained to.
  for (let pass = 0; pass < 4; pass++) {
    for (let x = 0; x < n; x++) for (const [row, m] of supersetOf[x]) {
      for (let c = 0; c < n; c++) forbid[row * n + c] |= forbid[x * n + c] & m;
    }
  }
  const forbidPair = (k, x, c) => {
    const bit = 1 << k;
    extra[x * n + c] |= bit; extra[x * n + c + 1] |= bit;
  };

  const code = new Int32Array(N);
  const done = new Uint8Array(n);
  // Bits a row's code will force onto chained outer rows: keep them rare.
  const outward = new Int32Array(n);
  for (let x = 0; x < n; x++) for (const [row, m] of supersetOf[x]) outward[row] |= m;
  for (let step = 0; step < n; step++) {
    // Next row: all rows it is chained to are done; fewest usable turns first.
    let x = -1;
    for (let y = 0; y < n; y++) {
      if (done[y] || supersetOf[y].some(([row]) => !done[row])) continue;
      if (x < 0 || popcount(rowMask[y]) < popcount(rowMask[x])) x = y;
    }
    if (x < 0) return null;
    const mask = rowMask[x];
    // Subsets of the row's moves grouped by amount sum.
    const bits = [];
    for (let k = 0; k < K; k++) if (mask >> k & 1) bits.push(k);
    const byResidue = Array.from({ length: 12 }, () => []);
    for (let sub = 0; sub < 1 << bits.length; sub++) {
      let m = 0, sum = 0;
      for (let i = 0; i < bits.length; i++) if (sub >> i & 1) { m |= 1 << bits[i]; sum += moves[bits[i]].amount; }
      byResidue[mod12(sum)].push(m);
    }
    // Forward DP over columns. State: (previous code, moves whose current
    // turned run has length 1). A run of length 1 may not be closed by a skip
    // or by the row end. Cost: outward-forced bits, plus a random tie-break.
    // Dials next to the edge must skip supersets of their inner neighbours.
    const limit = maxCode + (supersetOf[x].length ? 1 : 0);
    const stateKey = (prev, run1) => prev * 2 ** K + run1;
    let layer = new Map([[stateKey(mask, 0), { prev: mask, run1: 0, parent: null, code: 0, cost: 0 }]]);
    for (let c = 0; c < n; c++) {
      const d = x * n + c;
      let must = 0;
      for (const [row, m] of supersetOf[x]) must |= code[row * n + c] & m;
      const options = byResidue[mod12(total - target[d])]
        .filter(m => !(m & forbid[d]) && (m & must) === must && popcount(m & ~must) <= limit + (c === 0 || c === n - 1 ? 2 : 0))
        .map(m => [m, popcount(m & outward[x]) * 4 + rng()]);
      const next = new Map();
      for (const state of layer.values()) {
        for (const [m, extra] of options) {
          if (m & state.run1) continue;
          const run1 = state.prev & ~m & mask;
          const key = stateKey(m, run1), cost = state.cost + extra;
          const prior = next.get(key);
          if (!prior || cost < prior.cost) next.set(key, { prev: m, run1, parent: state, code: m, cost });
        }
      }
      if (next.size > beam) {
        const kept = [...next.entries()].sort((a, b) => a[1].cost - b[1].cost).slice(0, beam);
        next.clear();
        for (const [key, state] of kept) next.set(key, state);
      }
      if (!next.size) return null;
      layer = next;
    }
    let end = null;
    for (const state of layer.values()) if (!state.run1 && (!end || state.cost < end.cost)) end = state;
    if (!end) return null;
    for (let c = n - 1; c >= 0; c--, end = end.parent) code[x * n + c] = end.code;
    done[x] = 1;
  }
  // Every turn needs its wheel pin in the region and a bridge across each
  // gap between spines; add the missing ones as constraints and retry.
  let retry = false;
  const turned = (k, x, c) => !(code[x * n + c] >> k & 1);
  moves.forEach((move, k) => {
    const { cls } = move;
    for (const gap of cls.gaps) {
      let best = 0, bestCount = -1;
      for (let c = n > 4 ? 1 : 0; c + (n > 4 ? 2 : 1) < n; c++) {
        let count = 0;
        for (const x of gap) count += turned(k, x, c) + turned(k, x, c + 1);
        if (count > bestCount || count === bestCount && rng() < 0.3) { bestCount = count; best = c; }
      }
      if (bestCount < 2 * gap.length) {
        for (const x of gap) forbidPair(k, x, best);
        retry = true;
      }
    }
    if (cls.wheel !== null) { move.wheel = g.corners[cls.wheel]; return; }
    let corner = -1;
    for (let i = 0; i < 4 && corner < 0; i++) {
      const r = i & 2 ? n - 2 : 0, c = i & 1 ? n - 2 : 0;
      if (turned(k, r, c) && turned(k, r, c + 1) && turned(k, r + 1, c) && turned(k, r + 1, c + 1)) corner = i;
    }
    if (corner >= 0) move.wheel = g.corners[corner];
    else {
      const i = Math.floor(rng() * 4);
      forbidPair(k, i & 2 ? n - 1 : 0, i & 1 ? n - 2 : 0);
      retry = true;
    }
  });
  return retry ? { retry: true } : { code, moves };
}

// Region turned from `wheel` when the dials in `holes` are skipped.
function holeMove(g, holes, wheel) {
  const { N, P, pinDials, pinNear } = g;
  const alive = new Uint8Array(P);
  for (let p = 0; p < P; p++) {
    alive[p] = 1;
    for (let e = 0; e < 4; e++) if (holes[pinDials[4 * p + e]]) { alive[p] = 0; break; }
  }
  if (!alive[wheel]) return null;
  const region = new Uint8Array(P), cover = new Uint8Array(N);
  const queue = [wheel];
  region[wheel] = 1;
  for (let at = 0; at < queue.length; at++) {
    const p = queue[at];
    for (let e = 0; e < 4; e++) cover[pinDials[4 * p + e]] = 1;
    for (let q = 0; q < 8; q++) {
      const next = pinNear[8 * p + q];
      if (next < 0) break;
      if (alive[next] && !region[next]) { region[next] = 1; queue.push(next); }
    }
  }
  return { wheel, region, cover };
}

function moveObject(region, wheel, amount, back) {
  const pins = Array.from(region, inside => Boolean(inside) !== back);
  return { pins, wheel, amount: mod12(amount + 5) - 5, back };
}

// Turn amounts per class (class s keeps pin rows s, s+4, ... in the region).
// An interior dial row can skip the turns of two neighbouring classes.
const EIGHT = [[1, 2, 4, 7], [3, 5, 6, 8], [1, 2, 4, 7], [3, 5, 6, 8]];
const TEN = [[1, 2, 4, 7, 10], [3, 5, 6, 8, 9], [1, 2, 4, 7, 10], [3, 5, 6, 8, 9]];
// n = 4 has three classes and its middle rows see only one of them.
const SMALL = [[1, 2, 3, 4, 5, 7], [1, 2, 4, 8], [1, 2, 3, 4, 5, 7], []];
const CONFIGS = [
  { classes: EIGHT, maxCode: 2, tries: 6 },
  { classes: EIGHT, maxCode: 3, tries: 8 },
  { classes: TEN, maxCode: 2, tries: 8 },
  { classes: SMALL, maxCode: 3, tries: 8 },
];

// Turns for one side. `values` holds the side's dial hours in "covered dial
// gains +amount" units and is updated with what the returned turns do.
function planSide(g, values, back, rng, options) {
  const { N } = g;
  const target = new Uint8Array(N);
  let any = false;
  for (let d = 0; d < N; d++) { target[d] = mod12(-values[d]); if (target[d]) any = true; }
  if (!any) return [];
  const configs = options.configs ?? CONFIGS;
  const tries = options.tries ?? 8;
  for (const config of configs) {
    const extra = new Int32Array(N);
    for (let t = 0; t < (config.tries ?? tries); t++) {
      const plan = planCodes(g, target, config.classes, rng, config.maxCode ?? 3, options.beam ?? 60, extra);
      if (!plan || plan.retry) continue;
      // One turn per distinct hole set.
      const merged = new Map();
      plan.moves.forEach(({ amount, wheel }, k) => {
        const holes = new Uint8Array(N);
        let count = 0;
        for (let d = 0; d < N; d++) if (plan.code[d] >> k & 1) { holes[d] = 1; count++; }
        if (count === N) return;
        const key = holes.join('');
        const prior = merged.get(key);
        if (prior) prior.amount += amount; else merged.set(key, { holes, amount, wheel });
      });
      const turns = [];
      let exact = true;
      for (const { holes, amount, wheel } of merged.values()) {
        if (!mod12(amount)) continue;
        const turn = holeMove(g, holes, wheel);
        if (!turn) { exact = false; break; }
        for (let d = 0; d < N; d++) if (turn.cover[d] === holes[d]) { exact = false; break; }
        if (!exact) break;
        turns.push({ turn, amount });
      }
      if (!exact) continue;
      const moves = [];
      for (const { turn, amount } of turns) {
        for (let d = 0; d < N; d++) if (turn.cover[d]) values[d] += amount;
        moves.push(moveObject(turn.region, turn.wheel, amount, back));
      }
      return moves;
    }
  }
  return [];
}

export const internals = { planCodes, classesFor, geometry, holeMove, random };

export function solveLargeClockShort(n, state, progress, options = {}) {
  if (n < 4) return rectangleSolve(n, state, progress);
  const g = geometry(n), { N } = g, count = N;
  const rng = random(options.seed ?? 0x5eed);
  const backSlot = dial => count + dial - Number(dial > 0) - Number(dial > n - 1) - Number(dial > count - n);
  const isCorner = dial => dial === 0 || dial === n - 1 || dial === count - n || dial === count - 1;

  // Front: every front dial incl. corners. Back: back dials; corners must not move.
  const front = new Int32Array(N), back = new Int32Array(N);
  for (let d = 0; d < N; d++) {
    front[d] = mod12(state[d]);
    back[d] = isCorner(d) ? 0 : mod12(-state[backSlot(d)]);
  }
  progress?.(0.05);
  const moves = planSide(g, front, false, rng, options);
  progress?.(0.5);
  moves.push(...planSide(g, back, true, rng, options));
  progress?.(0.9);

  // Whatever is left (normally nothing) goes to the rectangle solver.
  const rest = new Int32Array(state.length);
  let leftover = false;
  for (let d = 0; d < N; d++) {
    if (isCorner(d)) rest[d] = mod12(front[d] + back[d]);
    else {
      rest[d] = mod12(front[d]);
      rest[backSlot(d)] = mod12(-back[d]);
    }
  }
  for (const value of rest) if (value) leftover = true;
  if (leftover) {
    for (const move of rectangleSolve(n, rest)) {
      moves.push({ pins: largeClockPins(n, move), wheel: move.wheel, amount: move.amount, back: move.back });
    }
  }
  // Never return more turns than the rectangle solver alone would.
  const baseline = rectangleSolve(n, state);
  progress?.(1);
  return baseline.length <= moves.length ? baseline : moves;
}
