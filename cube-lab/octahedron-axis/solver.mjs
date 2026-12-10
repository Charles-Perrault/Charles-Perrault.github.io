// State-only solver for #2509 Octahedron Axis.
//
// The simulator cuts a W=0.75 octahedron with three pairwise-orthogonal tilted axes
// (2/3,2/3,-1/3), (-1/3,2/3,2/3), (2/3,-1/3,2/3) at +/-1/8 and turns every slab by 90
// degrees. In that orthonormal frame the 26 pieces sit exactly on a 3x3x3 lattice and every
// pose is a signed permutation matrix, so the puzzle is a 3x3x3 with these differences from
// the stock cube solvers in cube-lab/vendor:
//   * centres show their orientation (each centre carries one tilted octahedron facet), i.e.
//     it is a "supercube" in centre orientation;
//   * the lattice corners (-1,-1,-1) and (1,1,1) carry a single facet on the 3-fold axis, so
//     their twist is invisible to the simulator's solved predicate;
//   * every legal move is a signed 90-degree slab turn (outer or middle) and the solved
//     predicate is invariant under any whole-puzzle rotation, so the metric is QSTM modulo
//     rotation (an outer pair turned the same way costs one middle-slice move).
// Neither vendored solver (cubejs two-phase, optimal3 HTM) models centre orientation, free
// corner twist or this metric, so the mapping is not exact and a dedicated two-phase search
// over the exact lattice group is used instead.
//
// Input is only the current piece poses (no history). Output is a list of legal simulator
// moves {axis, layer, dir}.

import { signedTurnMat3 } from './geometry.mjs';
import { getStaticPuzzle } from './puzzles.mjs';

// ---------------------------------------------------------------- integer 3x3 helpers
const I3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const imul = (a, b) => {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  }
  return o;
};
const iapply = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
const itrans = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const ieq = (a, b) => a.every((x, i) => x === b[i]);
const veq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const unit = (k, s = 1) => { const v = [0, 0, 0]; v[k] = s; return v; };
const det3 = (m) =>
  m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);

// Right-handed +90 degree rotation about +e_k: v -> e(e.v) + e x v.
function rh90(k) {
  const cols = [0, 1, 2].map((j) => {
    const v = unit(j), e = unit(k);
    const cross = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]];
    const d = e[0] * v[0] + e[1] * v[1] + e[2] * v[2];
    return [e[0] * d + cross[0], e[1] * d + cross[1], e[2] * d + cross[2]];
  });
  return [cols[0][0], cols[1][0], cols[2][0], cols[0][1], cols[1][1], cols[2][1], cols[0][2], cols[1][2], cols[2][2]];
}
const ROT = [0, 1, 2].map((k) => {
  const q = rh90(k), out = [I3];
  for (let i = 1; i < 4; i++) out.push(imul(q, out[i - 1]));
  return out; // ROT[k][r] = (RH +90 about e_k)^r
});

// ---------------------------------------------------------------- lattice cells
const CELLS = [];
for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
  if (x || y || z) CELLS.push([x, y, z]);
}
const ckey = (v) => (v[0] + 1) * 9 + (v[1] + 1) * 3 + (v[2] + 1);
const CELL_AT = new Int8Array(27).fill(-1);
CELLS.forEach((v, i) => { CELL_AT[ckey(v)] = i; });
const nnz = (v) => (v[0] !== 0) + (v[1] !== 0) + (v[2] !== 0);
const CORNER_CELLS = CELLS.filter((v) => nnz(v) === 3);
const EDGE_CELLS = CELLS.filter((v) => nnz(v) === 2);
const CENTER_CELLS = CELLS.filter((v) => nnz(v) === 1);
const indexer = (list) => { const t = new Int8Array(27).fill(-1); list.forEach((v, i) => { t[ckey(v)] = i; }); return t; };
const CORNER_AT = indexer(CORNER_CELLS), EDGE_AT = indexer(EDGE_CELLS), CENTER_AT = indexer(CENTER_CELLS);
const centerAxis = (v) => (v[0] ? 0 : v[1] ? 1 : 2);
const FREE_PLUS = CORNER_AT[ckey([1, 1, 1])];
const FREE_MINUS = CORNER_AT[ckey([-1, -1, -1])];
// Phase axis is lattice axis 1 ("y"): slice edges have y = 0, x/z centres must end even.
const SLICE_POS = EDGE_CELLS.map((v, i) => (v[1] === 0 ? i : -1)).filter((i) => i >= 0);
const UD_POS = EDGE_CELLS.map((v, i) => (v[1] !== 0 ? i : -1)).filter((i) => i >= 0);
const EDGE_CLASS_RANK = new Int8Array(12);
SLICE_POS.forEach((e, r) => { EDGE_CLASS_RANK[e] = r; });
UD_POS.forEach((e, r) => { EDGE_CLASS_RANK[e] = r; });
const IS_SLICE_EDGE = EDGE_CELLS.map((v) => v[1] === 0);
const XZ_CENTERS = CENTER_CELLS.map((v, i) => (centerAxis(v) !== 1 ? i : -1)).filter((i) => i >= 0);
const Y_CENTERS = CENTER_CELLS.map((v, i) => (centerAxis(v) === 1 ? i : -1)).filter((i) => i >= 0);

// ---------------------------------------------------------------- geometric lattice state
// geo[homeCell] = integer rotation L; the piece now sits at L * home.
const identityGeo = () => CELLS.map(() => I3);

function turnGeo(geo, axis, coord, Q) {
  return geo.map((L, i) => (iapply(L, CELLS[i])[axis] === coord ? imul(Q, L) : L));
}

function cornerTwist(pos, v) {
  const ax = v[0] ? 0 : v[1] ? 1 : 2;
  if (ax === 1) return 0;
  const chir = pos[0] * pos[1] * pos[2];
  return ax === 0 ? (chir > 0 ? 1 : 2) : chir > 0 ? 2 : 1;
}

// Cubie arrays relative to a frame whose centres are in place.
function extractCubie(geo) {
  const cp = new Int8Array(8), co = new Int8Array(8);
  const ep = new Int8Array(12), eo = new Int8Array(12), ct = new Int8Array(6);
  for (let i = 0; i < CELLS.length; i++) {
    const h = CELLS[i], L = geo[i], pos = iapply(L, h);
    const n = nnz(h);
    if (n === 3) {
      const p = CORNER_AT[ckey(pos)];
      cp[p] = CORNER_AT[ckey(h)];
      co[p] = cornerTwist(pos, iapply(L, [0, h[1], 0]));
    } else if (n === 2) {
      const p = EDGE_AT[ckey(pos)];
      ep[p] = EDGE_AT[ckey(h)];
      const ref = h[1] !== 0 ? [0, h[1], 0] : [0, 0, h[2]];
      const v = iapply(L, ref);
      eo[p] = pos[1] !== 0 ? (v[1] !== 0 ? 0 : 1) : v[2] !== 0 ? 0 : 1;
    } else {
      if (!veq(pos, h)) throw new Error('Centre frame is not normalised.');
      const k = centerAxis(h), t = unit((k + 1) % 3), lt = iapply(L, t);
      let r = 0;
      while (r < 4 && !veq(iapply(ROT[k][r], t), lt)) r++;
      if (r === 4) throw new Error('Centre is not rotated about its own axis.');
      ct[CENTER_AT[ckey(h)]] = r;
    }
  }
  return { cp, co, ep, eo, ct };
}

function mulCubie(s, m) {
  const cp = new Int8Array(8), co = new Int8Array(8), ep = new Int8Array(12), eo = new Int8Array(12), ct = new Int8Array(6);
  for (let i = 0; i < 8; i++) { cp[i] = s.cp[m.cp[i]]; co[i] = (s.co[m.cp[i]] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = s.ep[m.ep[i]]; eo[i] = s.eo[m.ep[i]] ^ m.eo[i]; }
  for (let i = 0; i < 6; i++) ct[i] = (s.ct[i] + m.ct[i]) & 3;
  return { cp, co, ep, eo, ct };
}

const IDENTITY_CUBIE = extractCubie(identityGeo());

function permParity(p) {
  let par = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) par ^= 1;
  return par;
}

export function cubieInvariants(c) {
  const twist = c.co.reduce((a, b) => a + b, 0) % 3;
  const flip = c.eo.reduce((a, b) => a + b, 0) % 2;
  const cpar = permParity(c.cp), epar = permParity(c.ep);
  const ctr = c.ct.reduce((a, b) => a + b, 0) % 2;
  return { twist, flip, cpar, epar, ctr, ok: twist === 0 && flip === 0 && cpar === epar && cpar === ctr };
}

// ---------------------------------------------------------------- macro moves (one axis block)
// Macro (k, a, b): the +1 layer of axis k turns a quarter turns and the -1 layer b quarter
// turns, both right-handed about +e_k, in the centre-fixed frame. A middle-slice move equals
// an outer pair turned together plus a whole rotation, so (1,1) costs one move.
const MACROS = [];
for (let k = 0; k < 3; k++) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
  if (!a && !b) continue;
  let best = null;
  for (const p of [0, 1, -1, 2]) for (const r of [0, 1, -1, 2]) for (const l of [0, 1, -1, 2]) {
    if (((r + p) & 3) !== a || ((l + p) & 3) !== b) continue;
    const cost = Math.abs(r) + Math.abs(l) + Math.abs(p);
    if (!best || cost < best.cost) best = { r, l, p, cost };
  }
  let geo = identityGeo();
  geo = turnGeo(geo, k, 1, ROT[k][a]);
  geo = turnGeo(geo, k, -1, ROT[k][b]);
  MACROS.push({
    k, a, b, cost: best.cost, decomp: best, cubie: extractCubie(geo),
    isH: k === 1 || (a % 2 === 0 && b % 2 === 0),
  });
}
const P1_MOVES = MACROS.map((_, i) => i);
const P2_MOVES = MACROS.map((m, i) => (m.isH ? i : -1)).filter((i) => i >= 0);

// ---------------------------------------------------------------- coordinates
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function permRank(arr) {
  const n = arr.length;
  let r = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (arr[j] < arr[i]) c++;
    r += c * FACT[n - 1 - i];
  }
  return r;
}
const SLICE_MASK_RANK = new Int16Array(4096).fill(-1);
{
  let r = 0;
  for (let m = 0; m < 4096; m++) {
    let bits = 0;
    for (let t = m; t; t &= t - 1) bits++;
    if (bits === 4) SLICE_MASK_RANK[m] = r++;
  }
}
const COORDS = {
  twist: { size: 2187, enc: (c) => { let v = 0; for (let i = 6; i >= 0; i--) v = v * 3 + c.co[i]; return v; } },
  flip: { size: 2048, enc: (c) => { let v = 0; for (let i = 10; i >= 0; i--) v = v * 2 + c.eo[i]; return v; } },
  slice: { size: 495, enc: (c) => { let m = 0; for (let i = 0; i < 12; i++) if (IS_SLICE_EDGE[c.ep[i]]) m |= 1 << i; return SLICE_MASK_RANK[m]; } },
  cbits: { size: 16, enc: (c) => XZ_CENTERS.reduce((v, ci, j) => v | ((c.ct[ci] & 1) << j), 0) },
  cperm: { size: 40320, enc: (c) => permRank(c.cp) },
  eperm: { size: 40320, enc: (c) => permRank(UD_POS.map((p) => EDGE_CLASS_RANK[c.ep[p]])) },
  sperm: { size: 24, enc: (c) => permRank(SLICE_POS.map((p) => EDGE_CLASS_RANK[c.ep[p]])) },
  ctr2: {
    size: 256,
    enc: (c) => c.ct[Y_CENTERS[0]] + 4 * c.ct[Y_CENTERS[1]] + 16 * XZ_CENTERS.reduce((v, ci, j) => v | ((c.ct[ci] >> 1) << j), 0),
  },
};

function buildMoveTable(coord, moves) {
  const M = moves.length, table = new Int32Array(coord.size * M).fill(-1);
  const reps = new Array(coord.size);
  const s0 = coord.enc(IDENTITY_CUBIE);
  reps[s0] = IDENTITY_CUBIE;
  const queue = [s0];
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi], rep = reps[c];
    for (let m = 0; m < M; m++) {
      const next = mulCubie(rep, MACROS[moves[m]].cubie), n = coord.enc(next);
      table[c * M + m] = n;
      if (!reps[n]) { reps[n] = next; queue.push(n); }
    }
  }
  if (queue.length !== coord.size) throw new Error(`Coordinate covers ${queue.length}/${coord.size}.`);
  return { table, solved: s0 };
}

// Dial's algorithm (costs 1 and 2) on the product of two coordinates.
function buildPrune(A, B, moves, startsA = [A.mt.solved], startsB = [B.mt.solved]) {
  const M = moves.length, nB = B.size, costs = moves.map((m) => MACROS[m].cost);
  const dist = new Uint8Array(A.size * nB).fill(255);
  const starts = startsA.flatMap((a) => startsB.map((b) => a * nB + b));
  for (const s of starts) dist[s] = 0;
  const buckets = [starts];
  for (let d = 0; d < buckets.length; d++) {
    const list = buckets[d];
    if (!list) continue;
    for (const idx of list) {
      if (dist[idx] !== d) continue;
      const a = (idx / nB) | 0, b = idx - a * nB;
      for (let m = 0; m < M; m++) {
        const ni = A.mt.table[a * M + m] * nB + B.mt.table[b * M + m], nd = d + costs[m];
        if (nd < dist[ni]) { dist[ni] = nd; (buckets[nd] ||= []).push(ni); }
      }
    }
  }
  return dist;
}

let TABLES = null;
export function initTables() {
  if (TABLES) return TABLES;
  const t0 = performance.now();
  const p1 = {}, p2 = {};
  for (const name of ['twist', 'flip', 'slice', 'cbits']) p1[name] = { ...COORDS[name], mt: buildMoveTable(COORDS[name], P1_MOVES) };
  for (const name of ['cperm', 'eperm', 'sperm', 'ctr2']) p2[name] = { ...COORDS[name], mt: buildMoveTable(COORDS[name], P2_MOVES) };
  TABLES = {
    p1, p2,
    pTS: buildPrune(p1.twist, p1.slice, P1_MOVES),
    pFS: buildPrune(p1.flip, p1.slice, P1_MOVES),
    pCT: buildPrune(p1.cbits, p1.twist, P1_MOVES),
    pCS: buildPrune(p2.cperm, p2.sperm, P2_MOVES),
    pES: buildPrune(p2.eperm, p2.sperm, P2_MOVES),
    pXS: buildPrune(p2.ctr2, p2.sperm, P2_MOVES),
    pCX: buildPrune(p2.cperm, p2.ctr2, P2_MOVES),
    pEX: buildPrune(p2.eperm, p2.ctr2, P2_MOVES),
  };
  TABLES.initMs = performance.now() - t0;
  return TABLES;
}

// ---------------------------------------------------------------- two-phase search
// Kociemba-style: phase 1 reaches H = <U, D, R2, L2, F2, B2> (+ paired y turns) with x/z centres
// even; phase 2 finishes inside H. All variants advance one phase-1 bound at a time and share
// the best total, so every variant contributes its short phase-1 solutions before any goes deep.
function multiTwoPhase(starts, { deadline, p2Cap = Infinity, maxTotal = 60 }) {
  const T = initTables();
  const { twist, flip, slice, cbits } = T.p1;
  const { cperm, eperm, sperm, ctr2 } = T.p2;
  const M1 = P1_MOVES.length, M2 = P2_MOVES.length;
  const tw = twist.mt.table, fl = flip.mt.table, sl = slice.mt.table, cb = cbits.mt.table;
  const cpT = cperm.mt.table, epT = eperm.mt.table, spT = sperm.mt.table, c2T = ctr2.mt.table;
  const { pTS, pFS, pCT, pCS, pES, pXS, pCX, pEX } = T;
  const axis1 = Int8Array.from(P1_MOVES, (m) => MACROS[m].k), cost1 = Int8Array.from(P1_MOVES, (m) => MACROS[m].cost);
  const isH1 = P1_MOVES.map((m) => MACROS[m].isH);
  const axis2 = Int8Array.from(P2_MOVES, (m) => MACROS[m].k), cost2 = Int8Array.from(P2_MOVES, (m) => MACROS[m].cost);
  let best = maxTotal + 1, bestPath = null, bestVariant = -1, aborted = false, nodes = 0, p1Cost = -1, phase2Calls = 0;
  let start = null, variant = -1;
  const path1 = [], path2 = [];
  const h2of = (cp, ep, sp, c2) =>
    Math.max(pCS[cp * 24 + sp], pES[ep * 24 + sp], pXS[c2 * 24 + sp], pCX[cp * 256 + c2], pEX[ep * 256 + c2]);
  const tick = () => {
    if ((++nodes & 8191) === 0 && performance.now() > deadline) aborted = true;
    return aborted;
  };

  function p2(cp, ep, sp, c2, g, bound, last, depth) {
    if (tick()) return -1;
    const h = h2of(cp, ep, sp, c2);
    if (g + h > bound) return -1;
    if (h === 0) { path2.length = depth; return g; }
    for (let m = 0; m < M2; m++) {
      if (axis2[m] === last) continue;
      const ng = g + cost2[m];
      if (ng > bound) continue;
      path2[depth] = m;
      const r = p2(cpT[cp * M2 + m], epT[ep * M2 + m], spT[sp * M2 + m], c2T[c2 * M2 + m], ng, bound, axis2[m], depth + 1);
      if (r >= 0) return r;
      if (aborted) return -1;
    }
    return -1;
  }

  function runPhase2(g1, depth) {
    let s = start;
    for (let i = 0; i < depth; i++) s = mulCubie(s, MACROS[P1_MOVES[path1[i]]].cubie);
    const cp = cperm.enc(s), ep = eperm.enc(s), sp = sperm.enc(s), c2 = ctr2.enc(s);
    const h = h2of(cp, ep, sp, c2);
    const maxB = Math.min(best - 1 - g1, p2Cap);
    if (h > maxB) return; // includes the H-only invariant (x/z centre half-turns vs slice parity)
    phase2Calls++;
    const last = depth ? axis1[path1[depth - 1]] : -1;
    for (let b = h; b <= maxB && !aborted; b++) {
      const g2 = p2(cp, ep, sp, c2, 0, b, last, 0);
      if (g2 >= 0) {
        best = g1 + g2;
        p1Cost = g1;
        bestVariant = variant;
        bestPath = [...path1.slice(0, depth).map((m) => P1_MOVES[m]), ...path2.map((m) => P2_MOVES[m])];
        return;
      }
    }
  }

  function p1(t, f, s, c, g, bound, last, depth) {
    if (tick()) return;
    const h = Math.max(pTS[t * 495 + s], pFS[f * 495 + s], pCT[c * 2187 + t]);
    if (g + h > bound) return;
    if (h === 0 && g === bound) {
      if (depth === 0 || !isH1[path1[depth - 1]]) runPhase2(g, depth);
      return;
    }
    for (let m = 0; m < M1; m++) {
      if (axis1[m] === last) continue;
      const ng = g + cost1[m];
      if (ng > bound) continue;
      path1[depth] = m;
      p1(tw[t * M1 + m], fl[f * M1 + m], sl[s * M1 + m], cb[c * M1 + m], ng, bound, axis1[m], depth + 1);
      if (aborted || bound >= best) return;
    }
  }

  const roots = starts.map((st) => {
    const t = twist.enc(st), f = flip.enc(st), s = slice.enc(st), c = cbits.enc(st);
    return { t, f, s, c, h: Math.max(pTS[t * 495 + s], pFS[f * 495 + s], pCT[c * 2187 + t]) };
  });
  const lowest = Math.min(...roots.map((r) => r.h));
  let bound = lowest;
  for (; bound < best && !aborted; bound++) {
    for (variant = 0; variant < starts.length && !aborted && bound < best; variant++) {
      const r = roots[variant];
      if (r.h > bound) continue;
      start = starts[variant];
      p1(r.t, r.f, r.s, r.c, 0, bound, -1, 0);
    }
  }
  return { path: bestPath, cost: bestPath ? best : Infinity, variant: bestVariant, aborted, nodes, p1Cost, phase2Calls, lastBound: bound };
}


// ---------------------------------------------------------------- simulator bridge
function axisNormals(definition) {
  return definition.axes.map((a) => a.normal);
}

const near = (x) => Math.abs(x - Math.round(x)) < 1e-3;

/** Convert simulator poses to the integer lattice state. Throws on unsupported input. */
export function readLatticeState(definition, poses) {
  const N = axisNormals(definition);
  if (definition.pieces.length !== 26 || poses.length !== 26) throw new Error('Unsupported: expected 26 pieces/poses.');
  const geo = new Array(26);
  const seenPos = new Set();
  definition.pieces.forEach((piece, pid) => {
    const h = N.map((n) => {
      const d = n[0] * piece.center[0] + n[1] * piece.center[1] + n[2] * piece.center[2];
      return d < -1 / 8 ? -1 : d > 1 / 8 ? 1 : 0;
    });
    const ci = CELL_AT[ckey(h)];
    if (ci < 0 || geo[ci]) throw new Error('Unsupported: piece does not map to a unique lattice cell.');
    const P = poses[pid];
    const L = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s += N[i][r] * P[r * 3 + c] * N[j][c];
      if (!near(s)) throw new Error('Unsupported: pose is not a lattice rotation (mid-turn or corrupted).');
      L[i * 3 + j] = Math.round(s) || 0;
    }
    if (det3(L) !== 1 || !ieq(imul(L, itrans(L)), I3)) throw new Error('Unsupported: pose is not a proper lattice rotation.');
    const pos = iapply(L, h);
    if (seenPos.has(ckey(pos))) throw new Error('Unsupported: two pieces occupy one lattice cell.');
    seenPos.add(ckey(pos));
    geo[ci] = L;
  });
  return geo;
}

/** Inverse of readLatticeState (used by tests to build imported states). */
export function latticeToPoses(definition, geo) {
  const N = axisNormals(definition);
  return definition.pieces.map((piece) => {
    const h = N.map((n) => {
      const d = n[0] * piece.center[0] + n[1] * piece.center[1] + n[2] * piece.center[2];
      return d < -1 / 8 ? -1 : d > 1 / 8 ? 1 : 0;
    });
    const L = geo[CELL_AT[ckey(h)]];
    const P = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s += N[i][r] * L[i * 3 + j] * N[j][c];
      P[r * 3 + c] = s;
    }
    return P;
  });
}

// Lattice rotation of a simulator move {axis:b, dir:+1}.
function simRotations(definition) {
  const N = axisNormals(definition);
  return N.map((n, b) => {
    const W = signedTurnMat3(n, Math.PI / 2);
    const L = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s += N[i][r] * W[r * 3 + c] * N[j][c];
      L[i * 3 + j] = Math.round(s) || 0;
    }
    if (ieq(L, ROT[b][1])) return 1;
    if (ieq(L, ROT[b][3])) return -1;
    throw new Error('Unexpected simulator turn matrix.');
  });
}

/** Apply simulator moves to an integer lattice state. */
export function applySimMovesToLattice(definition, geo, moves) {
  const chi = simRotations(definition);
  let g = geo;
  for (const mv of moves) g = turnGeo(g, mv.axis, mv.layer - 1, ROT[mv.axis][((mv.dir * chi[mv.axis]) % 4 + 4) % 4]);
  return g;
}

function centreFrame(geo) {
  const cols = [0, 1, 2].map((k) => iapply(geo[CELL_AT[ckey(unit(k))]], unit(k)));
  const R = [cols[0][0], cols[1][0], cols[2][0], cols[0][1], cols[1][1], cols[2][1], cols[0][2], cols[1][2], cols[2][2]];
  if (det3(R) !== 1) throw new Error('Unsupported: centres do not form a rigid frame.');
  return R;
}

/** Same notion as the simulator: solved up to whole rotation, free twist on the 3-fold corners. */
export function latticeSolved(geo) {
  const Rt = itrans(centreFrame(geo));
  return geo.every((L, i) => {
    const Lp = imul(Rt, L), h = CELLS[i];
    if (nnz(h) === 3 && h[0] === h[1] && h[1] === h[2]) return veq(iapply(Lp, h), h);
    return ieq(Lp, I3);
  });
}

const CYCLE = [0, 0, 1, 1, 0, 0, 0, 1, 0]; // e0->e1, e1->e2, e2->e0 (preserves the 3-fold diagonal)
const CYCLE_POW = [I3, CYCLE, imul(CYCLE, CYCLE)];
function conjugateGeo(geo, c) {
  const C = CYCLE_POW[c], Ct = itrans(C), out = new Array(26);
  geo.forEach((L, i) => { out[CELL_AT[ckey(iapply(C, CELLS[i]))]] = imul(imul(C, L), Ct); });
  return out;
}

function expandToSim(definition, macros, Rstart) {
  const chi = simRotations(definition);
  let R = Rstart;
  const out = [];
  const locate = (k) => {
    const v = iapply(R, unit(k));
    const b = v[0] ? 0 : v[1] ? 1 : 2;
    return { b, s: v[b] };
  };
  const face = (k, side, q) => {
    const { b, s } = locate(k);
    out.push({ axis: b, layer: side * s + 1, dir: q * s * chi[b] });
  };
  const paired = (k, q) => {
    const { b, s } = locate(k);
    const d = q * s;
    out.push({ axis: b, layer: 1, dir: -d * chi[b] });
    R = imul(ROT[b][(4 - d) % 4], R); // whole rotation by -d quarter turns about e_b
  };
  const reps = (n, fn) => { const q = n < 0 ? -1 : 1; for (let i = 0; i < Math.abs(n); i++) fn(q); };
  for (const { k, decomp } of macros) {
    reps(decomp.p, (q) => paired(k, q));
    reps(decomp.r, (q) => face(k, 1, q));
    reps(decomp.l, (q) => face(k, -1, q));
  }
  return out;
}

function centreLocalState(geo) {
  const R = centreFrame(geo), Rt = itrans(R);
  const local = geo.map((L) => imul(Rt, L));
  for (const i of [0, 1, 2]) {
    const h = unit(i), opp = unit(i, -1);
    if (!veq(iapply(local[CELL_AT[ckey(h)]], h), h) || !veq(iapply(local[CELL_AT[ckey(opp)]], opp), opp)) {
      throw new Error('Unsupported: centres do not form a rigid frame.');
    }
  }
  return { R, local };
}

function freeTwistStart(cub, t) {
  const co = Int8Array.from(cub.co);
  for (let p = 0; p < 8; p++) {
    if (cub.cp[p] === FREE_PLUS) co[p] = (co[p] - t + 3) % 3;
    else if (cub.cp[p] === FREE_MINUS) co[p] = (co[p] + t) % 3;
  }
  return { ...cub, co };
}

const isIdentityCubie = (c) =>
  c.cp.every((v, i) => v === i) && c.ep.every((v, i) => v === i) &&
  c.co.every((v) => v === 0) && c.eo.every((v) => v === 0) && c.ct.every((v) => v === 0);

/**
 * Verification helper: exact optimal move count (same metric as the simulator: one legal
 * signed slab turn = 1) by IDA* over the whole group with the admissible phase-1 heuristic.
 * Only practical for short distances. Returns null if the optimum exceeds maxDepth.
 */
export function exactOptimalLength(poses, { definition = getStaticPuzzle('octahedron-axis'), maxDepth = 8 } = {}) {
  const geo = readLatticeState(definition, poses);
  if (latticeSolved(geo)) return 0;
  const T = initTables();
  const { twist, flip, slice, cbits } = T.p1;
  const { pTS, pFS, pCT } = T;
  const { local } = centreLocalState(geo);
  const base = extractCubie(local);
  const starts = [0, 1, 2].map((t) => freeTwistStart(base, t));
  const dfs = (s, g, bound, last) => {
    const tw = twist.enc(s), sl = slice.enc(s);
    const h = Math.max(pTS[tw * 495 + sl], pFS[flip.enc(s) * 495 + sl], pCT[cbits.enc(s) * 2187 + tw]);
    if (g + h > bound) return false;
    if (h === 0 && isIdentityCubie(s)) return true;
    for (const m of P1_MOVES) {
      const mm = MACROS[m];
      if (mm.k === last || g + mm.cost > bound) continue;
      if (dfs(mulCubie(s, mm.cubie), g + mm.cost, bound, mm.k)) return true;
    }
    return false;
  };
  for (let bound = 1; bound <= maxDepth; bound++) {
    if (starts.some((s) => dfs(s, 0, bound, -1))) return bound;
  }
  return null;
}

/**
 * Solve from poses only.
 * @param {number[][]} poses 26 row-major 3x3 world rotations (simulator.snapshotPoses()).
 * @param {{definition?:object, budgetMs?:number}} options
 * @returns {{moves:{axis:number,layer:number,dir:number}[], length:number, ms:number, initMs:number, variants:number}}
 */
export function solveOctahedronAxis(poses, { definition = getStaticPuzzle('octahedron-axis'), budgetMs = 1500, p2Cap = 20, hardLimitMs = 60000 } = {}) {
  const tStart = performance.now();
  const geo = readLatticeState(definition, poses);
  const { R, local } = centreLocalState(geo);
  const base = extractCubie(local);
  const inv = cubieInvariants(base);
  if (!inv.ok) throw new Error(`Unreachable state (twist ${inv.twist}, flip ${inv.flip}, parities ${inv.cpar}/${inv.epar}/${inv.ctr}).`);
  if (latticeSolved(geo)) return { moves: [], length: 0, ms: performance.now() - tStart, initMs: 0, variants: 0 };

  const T = initTables();
  const tSearch = performance.now();
  const variants = [];
  // Variant (c, t): c re-labels the lattice axes (each axis gets to be the phase-2 axis), t
  // targets the (1,1,1)/(-1,-1,-1) corner pieces twisted by +t/-t about the 3-fold axis
  // (invisible to the solved predicate). Twist belongs to the pieces, so it is folded into
  // the start state rather than relaxed in the position-based phase-1 coordinate.
  for (let t = 0; t < 3; t++) for (let c = 0; c < 3; c++) {
    variants.push({ c, t, start: freeTwistStart(extractCubie(conjugateGeo(local, c)), t) });
  }
  const starts = variants.map((v) => v.start);
  let res = multiTwoPhase(starts, { deadline: tSearch + budgetMs, p2Cap });
  // Budget too small for any plan: keep searching with growing budgets and no phase-2 cap.
  for (let extra = budgetMs; !res.path && extra <= hardLimitMs; extra *= 2) {
    res = multiTwoPhase(starts, { deadline: performance.now() + extra });
  }
  if (!res.path) throw new Error(`Unsupported: no plan found within ${hardLimitMs} ms.`);
  const best = { ...res, c: variants[res.variant].c, t: variants[res.variant].t };
  // Map macros from the conjugated frame back to the centre frame: axis k -> k - c.
  const macros = best.path.map((m) => {
    const mm = MACROS[m];
    return { ...mm, k: (mm.k - best.c + 3) % 3 };
  });
  const moves = expandToSim(definition, macros, R);
  const after = applySimMovesToLattice(definition, geo, moves);
  if (!latticeSolved(after)) {
    const Rt2 = itrans(centreFrame(after));
    const bad = after.map((L, i) => [CELLS[i].join(','), imul(Rt2, L).join('')]).filter(([, s]) => s !== I3.join(''));
    throw new Error(`Internal error: plan does not solve lattice state. ${JSON.stringify(bad)} c=${best.c}`);
  }
  return {
    moves, length: moves.length, ms: performance.now() - tStart, initMs: T.initMs, variants: variants.length,
    search: { variant: best.variant, axisRelabel: best.c, freeTwist: best.t, phase1: best.p1Cost, nodes: best.nodes, phase2Calls: best.phase2Calls, lastBound: best.lastBound, exhausted: !best.aborted },
  };
}
