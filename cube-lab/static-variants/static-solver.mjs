// Exact state-only solver for the shipped static-variants puzzles.
// Independently written; uses only the public StaticAxisPuzzle engine and
// puzzles.mjs definitions. Input is a snapshot of part poses (no history).
// Output is a list of elementary engine turns {axis, layer, dir}; each counts
// as one primitive turn (one TurningAngle step of one non-fixed layer).
import { buildModel, applyT, normalize, stateKey, importPoses } from './static-solver-model.mjs';

export { buildModel, importPoses };

// ---- open-addressing table keyed by an exact integer < 2^53 -------------
export class KeyTable {
  constructor(log2 = 16) { this.alloc(log2); }
  alloc(log2) {
    this.log2 = log2; this.cap = 2 ** log2; this.mask = this.cap - 1;
    this.keys = new Float64Array(this.cap); this.vals = new Uint8Array(this.cap); this.size = 0;
  }
  slot(key) {
    const lo = key % 4294967296, hi = (key - lo) / 4294967296;
    let i = (Math.imul(lo | 0, 0x9E3779B1) ^ Math.imul(hi | 0, 0x85EBCA77)) >>> 0;
    i = (i ^ (i >>> 15)) & this.mask;
    const k1 = key + 1;
    while (true) {
      const x = this.keys[i];
      if (x === 0 || x === k1) return i;
      i = (i + 1) & this.mask;
    }
  }
  get(key) { const i = this.slot(key); return this.keys[i] === 0 ? -1 : this.vals[i]; }
  set(key, v) {
    if ((this.size + 1) * 10 > this.cap * 7) this.grow();
    const i = this.slot(key);
    if (this.keys[i] === 0) { this.keys[i] = key + 1; this.size++; }
    this.vals[i] = v;
  }
  grow() {
    const { keys, vals } = this; this.alloc(this.log2 + 1);
    for (let i = 0; i < keys.length; i++) if (keys[i] !== 0) { const j = this.slot(keys[i] - 1); this.keys[j] = keys[i]; this.vals[j] = vals[i]; this.size++; }
  }
}

// Mixed-radix exact key over the parts that can vary (frame part excluded).
export function coder(M, frame) {
  const parts = [], radix = [];
  for (let p = 0; p < M.nP; p++) if (M.nv[p] > 1 && !(frame && p === M.R)) { parts.push(p); radix.push(M.nv[p]); }
  const span = radix.reduce((t, r) => t * r, 1);
  if (!(span < 2 ** 53)) throw new Error('state key exceeds 2^53');
  const encode = s => { let k = 0; for (let i = 0; i < parts.length; i++) k = k * radix[i] + s[parts[i]]; return k; };
  const decode = (k, out) => {
    for (let i = parts.length - 1; i >= 0; i--) { const r = radix[i], d = k % r; out[parts[i]] = d; k = (k - d) / r; }
    return out;
  };
  return { parts, radix, span, encode, decode };
}

// Breadth-first search over the whole reachable state space from the goal
// set (multi-source). In frame mode the space is states modulo realisable
// whole-puzzle rotations, valid because the goal set is closed under them.
export function fullBFS(M, { frame = !!M.frameMoves, log = null, maxStates = 6e7 } = {}) {
  const C = coder(M, frame), table = new KeyTable(16);
  const moves = frame ? M.frameMoves : M.searchMoves;
  const starts = frame ? [...M.frameGoals.values()] : M.goalStates;
  const template = frame ? starts[0].slice() : new Uint8Array(M.nP); // fixed parts keep their goal class
  let frontier = [];
  for (const s of starts) { const k = C.encode(s); if (table.get(k) < 0) { table.set(k, 0); frontier.push(k); } }
  const counts = [frontier.length];
  const s = template.slice(), t = new Uint8Array(M.nP);
  for (let d = 0; frontier.length; d++) {
    const next = [];
    for (const k of frontier) {
      C.decode(k, s);
      for (const m of moves) {
        applyT(m.t, s, t);
        const k2 = C.encode(t);
        if (table.get(k2) < 0) { table.set(k2, d + 1); next.push(k2); if (table.size > maxStates) throw new Error('state space larger than maxStates'); }
      }
    }
    if (next.length) counts.push(next.length);
    if (log) log(d + 1, next.length, table.size);
    frontier = next;
  }
  return { table, coder: C, counts, frame, total: table.size };
}

// Solve by exact distance-table descent. Returns null if unreachable.
export function solveWithTable(M, T, s0) {
  const look = s => T.table.get(T.coder.encode(T.frame ? normalize(M, s) : s));
  let s = s0.slice(), d = look(s);
  if (d < 0) return null;
  const out = [];
  while (d > 0) {
    let found = false;
    for (const m of M.searchMoves) {
      const n = applyT(m.t, s);
      if (look(n) === d - 1) { out.push(m); s = n; d--; found = true; break; }
    }
    if (!found) throw new Error('distance table inconsistent');
  }
  if (!M.isGoal(s) && !(T.frame && M.frameGoals.has(stateKey(normalize(M, s))))) throw new Error('descent did not reach goal');
  return out;
}

export const toEngineMove = m => ({ axis: m.axis, layer: m.layer, dir: m.dir });
