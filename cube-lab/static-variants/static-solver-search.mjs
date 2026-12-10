// Pattern databases + IDA* over the compact model. Independently written.
import { applyT, normalize } from './static-solver-model.mjs';

// Exact sparse map integer(<2^53) -> distance; 255 = absent.
class HashDist {
  constructor() { this.alloc(16); }
  alloc(log2) { this.cap = 2 ** log2; this.log2 = log2; this.mask = this.cap - 1; this.keys = new Float64Array(this.cap); this.vals = new Uint8Array(this.cap); this.size = 0; }
  slot(key) {
    const lo = key % 4294967296, hi = (key - lo) / 4294967296;
    let i = (Math.imul(lo | 0, 0x9E3779B1) ^ Math.imul(hi | 0, 0x85EBCA77)) >>> 0;
    i = (i ^ (i >>> 15)) & this.mask;
    const k1 = key + 1;
    for (;;) { const x = this.keys[i]; if (x === 0 || x === k1) return i; i = (i + 1) & this.mask; }
  }
  get(key) { const i = this.slot(key); return this.keys[i] === 0 ? 255 : this.vals[i]; }
  set(key, v) {
    if ((this.size + 1) * 10 > this.cap * 7) this.grow();
    const i = this.slot(key);
    if (this.keys[i] === 0) { this.keys[i] = key + 1; this.size++; }
    this.vals[i] = v;
  }
  grow() { const { keys, vals } = this; this.alloc(this.log2 + 1); for (let i = 0; i < keys.length; i++) if (keys[i] !== 0) { const j = this.slot(keys[i] - 1); this.keys[j] = keys[i]; this.vals[j] = vals[i]; this.size++; } }
  *values() { for (let i = 0; i < this.cap; i++) if (this.keys[i] !== 0) yield this.vals[i]; }
}

// Exact pattern database: BFS distance (in primitive turns) from the goal set
// of the abstraction that only looks at `parts`. Admissible for the full
// puzzle because every full move projects onto one abstract move of cost 1.
// Frame models are abstracted after normalisation (frame moves); a state's
// frame distance equals its true distance because the goal set is closed
// under realisable whole-puzzle rotations (checked in buildModel).
export function buildPDB(M, parts, { frame = !!M.frameMoves } = {}) {
  const radix = parts.map(p => M.nv[p]);
  const size = radix.reduce((t, r) => t * r, 1);
  if (!(size < 2 ** 53)) throw new Error('pattern too large');
  const mul = []; { let w = 1; for (let i = parts.length - 1; i >= 0; i--) { mul[i] = w; w *= radix[i]; } }
  // dense array for small index spaces, exact hash table for sparse large ones
  const dist = size <= 4e7 ? new Uint8Array(size).fill(255) : new HashDist();
  const moves = (frame ? M.frameMoves : M.searchMoves).map(m => parts.map(p => m.t[p]));
  const starts = frame ? [...M.frameGoals.values()] : M.goalStates;
  let queue = new Float64Array(1024), qh = 0, qt = 0;
  const push = x => { if (qt === queue.length) { const n = new Float64Array(queue.length * 2); n.set(queue); queue = n; } queue[qt++] = x; };
  const dense = dist instanceof Uint8Array;
  const get = dense ? k => dist[k] : k => dist.get(k);
  const set = dense ? (k, v) => { dist[k] = v; } : (k, v) => dist.set(k, v);
  for (const s of starts) {
    let k = 0; parts.forEach((p, i) => { k += s[p] * mul[i]; });
    if (get(k) === 255) { set(k, 0); push(k); }
  }
  const cur = new Array(parts.length);
  while (qh < qt) {
    const k = queue[qh++], d = get(k) + 1;
    let x = k; for (let i = 0; i < parts.length; i++) { cur[i] = Math.floor(x / mul[i]); x -= cur[i] * mul[i]; }
    for (const mt of moves) {
      let k2 = 0; for (let i = 0; i < parts.length; i++) k2 += mt[i][cur[i]] * mul[i];
      if (get(k2) === 255) { set(k2, d); push(k2); }
    }
    if (qh > 1 << 20 && qh > qt / 2) { queue = queue.slice(qh, qt); qt -= qh; qh = 0; }
  }
  let reach = 0, max = 0;
  for (const d of dense ? dist : dist.values()) if (d !== 255) { reach++; if (d > max) max = d; }
  return { parts, mul, dist, get, frame, size, reachable: reach, max, dense };
}

// Exact pattern database for k parts that share one cell orbit in which every
// part's class is exactly its cell (true for all Alpha cube parts; checked).
// Abstract state = ordered k-tuple of distinct orbit cells, ranked densely
// (12P8 = 19,958,400 entries), so larger patterns fit in memory.
export function buildPermPDB(M, parts) {
  if (M.frameMoves) throw new Error('perm PDB is for non-frame models');
  const cellsOf = p => M.classCell[p];
  const orbit = [...new Set(cellsOf(parts[0]))].sort((a, b) => a - b), n = orbit.length, k = parts.length;
  const local = new Map(orbit.map((c, i) => [c, i]));
  for (const p of parts) {
    if (M.nv[p] !== n || new Set(cellsOf(p)).size !== n || !cellsOf(p).every(c => local.has(c))) throw new Error('parts do not share a simple orbit');
  }
  // class -> local cell, and the cell permutation of each move
  const toCell = parts.map(p => Int8Array.from(cellsOf(p), c => local.get(c)));
  const cellPerm = M.searchMoves.map(m => {
    const perm = new Int8Array(n).fill(-1);
    for (const p of parts) for (let v = 0; v < n; v++) {
      const a = local.get(M.classCell[p][v]), b = local.get(M.classCell[p][m.t[p][v]]);
      if (perm[a] >= 0 && perm[a] !== b) throw new Error('inconsistent cell permutation'); perm[a] = b;
    }
    // cells not visited by these parts' classes cannot occur (orbit covered)
    return perm;
  });
  const fall = []; for (let i = 0; i <= k; i++) { let f = 1; for (let j = 0; j < k - i - 1; j++) f *= n - i - 1 - j; fall.push(f); }
  // fall[i] = (n-i-1)P(k-i-1): weight of position i in the rank
  const size = fall[0] * n;
  const POP = new Uint8Array(1 << n); for (let x = 1; x < POP.length; x++) POP[x] = POP[x >> 1] + (x & 1);
  const rank = cells => {
    let r = 0, used = 0;
    for (let i = 0; i < k; i++) { const c = cells[i]; r += (c - POP[used & ((1 << c) - 1)]) * fall[i]; used |= 1 << c; }
    return r;
  };
  const unrank = (r, out) => {
    let used = 0;
    for (let i = 0; i < k; i++) {
      let d = Math.floor(r / fall[i]); r -= d * fall[i];
      let c = 0; for (;; c++) if (!(used & (1 << c))) { if (d === 0) break; d--; }
      out[i] = c; used |= 1 << c;
    }
    return out;
  };
  const dist = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size); let qh = 0, qt = 0;
  for (const s of M.goalStates) {
    const r = rank(parts.map((p, i) => toCell[i][s[p]]));
    if (dist[r] === 255) { dist[r] = 0; queue[qt++] = r; }
  }
  const cur = new Int8Array(k), nxt = new Int8Array(k);
  while (qh < qt) {
    const r = queue[qh++], d = dist[r] + 1;
    unrank(r, cur);
    for (const perm of cellPerm) {
      for (let i = 0; i < k; i++) nxt[i] = perm[cur[i]];
      const r2 = rank(nxt);
      if (dist[r2] === 255) { dist[r2] = d; queue[qt++] = r2; }
    }
  }
  let max = 0; for (let i = 0; i < size; i++) if (dist[i] !== 255 && dist[i] > max) max = dist[i];
  const tmp = new Int8Array(k);
  const index = s => { for (let i = 0; i < k; i++) tmp[i] = toCell[i][s[parts[i]]]; return rank(tmp); };
  return { kind: 'perm', parts, dist, index, size, reachable: qt, max, frame: false };
}

export function heuristic(M, pdbs, s) {
  let h = 0, n = null;
  for (const P of pdbs) {
    if (P.kind === 'perm') { const d = P.dist[P.index(s)]; if (d === 255) return Infinity; if (d > h) h = d; continue; }
    const x = P.frame ? (n ??= normalize(M, s)) : s;
    let k = 0; for (let i = 0; i < P.parts.length; i++) k += x[P.parts[i]] * P.mul[i];
    const d = P.dense ? P.dist[k] : P.dist.get(k);
    if (d === 255) return Infinity; // abstract state unreachable => state unreachable
    if (d > h) h = d;
  }
  return h;
}

// Move-sequence pruning that never removes an optimal solution:
//  * turns of different layers of one axis commute -> layers non-decreasing;
//  * a run on one layer never reverses direction and is at most half a turn
//    long (a half turn only in dir +1).
export function allowed(M, prev, run, m) {
  if (!prev) return true;
  if (m.axis !== prev.axis) return true;
  if (m.layer < prev.layer) return false;
  if (m.layer > prev.layer) return true;
  if (m.dir !== prev.dir) return false;
  const order = Math.round(2 * Math.PI / M.engine.axes[m.axis].turning[m.layer]);
  if (2 * (run + 1) > order) return false;
  if (2 * (run + 1) === order && m.dir !== 1) return false;
  return true;
}

// IDA* (weight 1 = optimal). Returns { moves, optimal, nodes, bound } or
// { moves: null, nodes, bound } when the node budget is exhausted; `bound` is
// then a proven lower bound on the optimal length.
// Options: isGoal (sub-goal predicate; pdbs must be admissible for it) and
// onSolution(path) -> true to stop, false to keep enumerating solutions of the
// current threshold (used to pick among equal-length phase-1 solutions).
export function idaStar(M, s0, pdbs, { weight = 1, maxNodes = 5e7, deadline = Infinity, isGoal = M.isGoal, onSolution = null } = {}) {
  const ms = M.searchMoves;
  let nodes = 0, aborted = false;
  const path = [];
  const h0 = heuristic(M, pdbs, s0);
  if (h0 === Infinity) return { moves: null, unreachable: true, nodes: 0, bound: Infinity };
  let bound = Math.ceil(weight * h0);
  const bufs = [];
  const getBuf = d => bufs[d] ??= new Uint8Array(M.nP);
  function dfs(s, g, prev, run) {
    if (isGoal(s)) { if (!onSolution) return true; firstSol ??= path.slice(); if (onSolution(path.slice())) return true; return false; }
    for (const m of ms) {
      if (!allowed(M, prev, run, m)) continue;
      if (++nodes > maxNodes || ((nodes & 0xffff) === 0 && Date.now() > deadline)) { aborted = true; return false; }
      const t = applyT(m.t, s, getBuf(g + 1));
      const h = heuristic(M, pdbs, t);
      if (g + 1 + weight * h > bound) { if (g + 1 + weight * h < next) next = g + 1 + weight * h; continue; }
      path.push(m);
      const nrun = prev && prev.axis === m.axis && prev.layer === m.layer ? run + 1 : 1;
      if (dfs(t, g + 1, m, nrun)) return true;
      path.pop();
      if (aborted) return false;
    }
    return false;
  }
  let next, firstSol = null;
  let proven = 0; // every solution shorter than `proven` has been excluded (weight 1 only)
  while (true) {
    next = Infinity;
    if (dfs(s0.slice(), 0, null, 0)) return { moves: path.slice(), optimal: weight === 1, nodes, bound: path.length };
    if (firstSol) return { moves: firstSol, optimal: weight === 1, nodes, bound: firstSol.length, partial: aborted };
    if (aborted) return { moves: null, nodes, bound: weight === 1 ? Math.max(proven, h0) : h0 };
    if (next === Infinity) return { moves: null, unreachable: true, nodes, bound: Infinity };
    bound = Math.ceil(next);
    if (weight === 1) proven = bound; // no solution shorter than the next threshold

  }
}
