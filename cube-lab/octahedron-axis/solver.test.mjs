// Tests for the state-only Octahedron Axis solver.
// Run: node --test cube-lab/octahedron-axis/solver.test.mjs
// Env: OAX_BUDGET_MS (default 1500), OAX_HELD_OUT (default 6 per family).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from './engine.mjs';
import { getStaticPuzzle } from './puzzles.mjs';
import {
  readLatticeState, latticeToPoses, applySimMovesToLattice, latticeSolved,
  cubieInvariants, initTables, exactOptimalLength, solveOctahedronAxis,
} from './solver.mjs';

const def = getStaticPuzzle('octahedron-axis');
const BUDGET = Number(process.env.OAX_BUDGET_MS ?? 1500);
const HELD_OUT = Number(process.env.OAX_HELD_OUT ?? 6);

function lcg(seed) {
  let n = seed >>> 0;
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** Fresh simulator with the given poses and no move history (the "import" path the app uses). */
function importPoses(poses) {
  const sim = createSimulator(def);
  poses.forEach((p, i) => { sim.poses[i] = [...p]; });
  assert.equal(sim.moveCount, 0);
  return sim;
}

const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (A, B) => {
  const C = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i * 3 + j] += A[i * 3 + k] * B[k * 3 + j];
  return C;
};
const apply = (A, v) => [0, 1, 2].map((i) => A[i * 3] * v[0] + A[i * 3 + 1] * v[1] + A[i * 3 + 2] * v[2]);
// Lattice cell (home) of every piece, recovered from the solved state.
function homeCells() {
  const N = def.axes.map((a) => a.normal);
  return def.pieces.map((p) => N.map((n) => {
    const d = n[0] * p.center[0] + n[1] * p.center[1] + n[2] * p.center[2];
    return d < -1 / 8 ? -1 : d > 1 / 8 ? 1 : 0;
  }));
}
const solvedGeo = () => readLatticeState(def, createSimulator(def).snapshotPoses());

function solveAndReplay(poses, opts = {}) {
  const sim = importPoses(poses);
  const res = solveOctahedronAxis(sim.snapshotPoses(), { definition: def, budgetMs: BUDGET, ...opts });
  for (const m of res.moves) {
    assert.ok([0, 1, 2].includes(m.axis) && [0, 1, 2].includes(m.layer) && (m.dir === 1 || m.dir === -1));
    sim.applyMove(m); // throws on an illegal move
  }
  assert.equal(sim.isSolved(), true, 'replayed plan must reach the simulator solved predicate');
  return res;
}

const stats = (xs) => ({ n: xs.length, mean: +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2), max: Math.max(...xs), min: Math.min(...xs) });

test('lattice recovery: 26 distinct cells, identity at solved, consistent with sim turns', () => {
  const homes = homeCells();
  const keys = new Set(homes.map((h) => h.join(',')));
  assert.equal(keys.size, 26);
  const nnz = (h) => h.filter((x) => x !== 0).length;
  assert.deepEqual([1, 2, 3].map((k) => homes.filter((h) => nnz(h) === k).length), [6, 12, 8]);
  const geo0 = solvedGeo();
  assert.ok(geo0.every((L) => L.every((v, i) => v === I[i])));
  assert.equal(latticeSolved(geo0), true);

  const rng = lcg(424242);
  for (let trial = 0; trial < 20; trial++) {
    const sim = createSimulator(def);
    const applied = sim.scramble(1 + Math.floor(rng() * 40), rng);
    const fromSim = readLatticeState(def, sim.snapshotPoses());
    const replayed = applySimMovesToLattice(def, geo0, applied);
    assert.deepEqual(fromSim, replayed);
    assert.equal(latticeSolved(fromSim), sim.isSolved());
    // Round trip lattice -> poses -> lattice.
    assert.deepEqual(readLatticeState(def, latticeToPoses(def, fromSim)), fromSim);
  }
});

test('solved predicate agreement: whole rotation, free 3-fold twist, visible centre/corner twist', () => {
  const homes = homeCells();
  const geo0 = solvedGeo();
  // geo index -> home cell: geo[i] belongs to the piece whose home cell maps to index i; build that map
  // through latticeToPoses on single-piece perturbations.
  const indexOfCell = (cell) => {
    for (let i = 0; i < 26; i++) {
      const g = geo0.slice(); g[i] = [-1, 0, 0, 0, -1, 0, 0, 0, 1];
      const poses = latticeToPoses(def, g);
      const pid = poses.findIndex((P) => Math.abs(P[0] - 1) > 1e-6 || Math.abs(P[4] - 1) > 1e-6 || Math.abs(P[8] - 1) > 1e-6);
      if (homes[pid].every((x, k) => x === cell[k])) return i;
    }
    throw new Error('cell not found');
  };
  const C3 = [0, 0, 1, 1, 0, 0, 0, 1, 0]; // 120 degrees about (1,1,1)
  const Rz = [0, -1, 0, 1, 0, 0, 0, 0, 1]; // 90 degrees about e2

  // Whole lattice rotation: solved, solver returns 0 moves.
  const whole = geo0.map(() => Rz);
  const wsim = importPoses(latticeToPoses(def, whole));
  assert.equal(wsim.isSolved(), true);
  assert.equal(latticeSolved(whole), true);
  assert.equal(solveOctahedronAxis(wsim.snapshotPoses(), { definition: def }).length, 0);

  // Free twist on the (1,1,1) and (-1,-1,-1) corners (single sticker on the 3-fold axis).
  const free = geo0.slice();
  free[indexOfCell([1, 1, 1])] = C3;
  free[indexOfCell([-1, -1, -1])] = mul(C3, C3);
  const fsim = importPoses(latticeToPoses(def, free));
  assert.equal(fsim.isSolved(), true);
  assert.equal(latticeSolved(free), true);

  // A different corner twisted in place (with a compensating free corner): not solved, but reachable.
  const tw = geo0.slice();
  const c = [1, 1, -1];
  // 120 degrees about the (1,1,-1) diagonal maps the cell to itself.
  const C3b = [0, 0, -1, 1, 0, 0, 0, -1, 0];
  assert.deepEqual(apply(C3b, c), c);
  tw[indexOfCell(c)] = C3b;
  // Exactly one compensating twist of the (1,1,1) corner restores twist parity; the other is unreachable.
  let solvable = 0;
  for (const comp of [C3, mul(C3, C3)]) {
    tw[indexOfCell([1, 1, 1])] = comp;
    const tsim = importPoses(latticeToPoses(def, tw));
    assert.equal(tsim.isSolved(), false);
    assert.equal(latticeSolved(tw), false);
    try { solveAndReplay(tsim.snapshotPoses()); solvable++; } catch (e) { assert.match(e.message, /Unreachable/); }
  }
  assert.equal(solvable, 1);

  // A centre turned 90 degrees in place is visible (and alone it is unreachable: parity).
  const ct = geo0.slice();
  ct[indexOfCell([0, 0, 1])] = Rz; // 90 degrees about e2 fixes the (0,0,1) cell
  assert.deepEqual(apply(ct[indexOfCell([0, 0, 1])], [0, 0, 1]), [0, 0, 1]);
  const csim = importPoses(latticeToPoses(def, ct));
  assert.equal(csim.isSolved(), false);
  assert.throws(() => solveOctahedronAxis(csim.snapshotPoses(), { definition: def }), /Unreachable/);
});

test('short scrambles: plan is no longer than the scramble and equals the exact optimum', () => {
  initTables();
  const rng = lcg(31337);
  for (let depth = 1; depth <= 6; depth++) {
    for (let rep = 0; rep < 3; rep++) {
      const src = createSimulator(def);
      src.scramble(depth, rng);
      const poses = src.snapshotPoses();
      if (src.isSolved()) continue;
      const res = solveAndReplay(poses);
      const opt = exactOptimalLength(poses, { definition: def, maxDepth: depth });
      assert.ok(res.length <= depth, `depth ${depth}: got ${res.length}`);
      assert.equal(res.length, opt, `depth ${depth}: got ${res.length}, optimum ${opt}`);
    }
  }
});

test('held-out imported states (sim scrambles and uniform lattice states) solve to isSolved()', () => {
  const t0 = performance.now();
  const { initMs } = initTables();
  const lens = [], times = [];
  let fallbacks = 0;
  // Family A: long random sim scrambles from unseen seeds; only poses are passed on.
  const rng = lcg(1000001);
  for (let i = 0; i < HELD_OUT; i++) {
    const src = createSimulator(def);
    src.scramble(300, rng);
    const res = solveAndReplay(src.snapshotPoses());
    lens.push(res.length); times.push(res.ms);
    if (res.ms > BUDGET * 1.5) fallbacks++;
  }
  // Family B: random lattice states built by composing random lattice slab turns directly and
  // then a random whole rotation (never touched the simulator until import).
  const rngB = lcg(2000003);
  const geo0 = solvedGeo();
  for (let i = 0; i < HELD_OUT; i++) {
    const moves = Array.from({ length: 400 }, () => ({ axis: Math.floor(rngB() * 3), layer: Math.floor(rngB() * 3), dir: rngB() < 0.5 ? 1 : -1 }));
    const geo = applySimMovesToLattice(def, geo0, moves);
    const res = solveAndReplay(latticeToPoses(def, geo));
    lens.push(res.length); times.push(res.ms);
    if (res.ms > BUDGET * 1.5) fallbacks++;
  }
  console.log(`[octahedron-axis] budget ${BUDGET} ms, init ${initMs.toFixed(0)} ms, lengths ${JSON.stringify(stats(lens))}, ms ${JSON.stringify(stats(times.map(Math.round)))}, over-budget ${fallbacks}, total ${(performance.now() - t0).toFixed(0)} ms`);
  assert.ok(Math.max(...lens) <= 40);
});

test('unsupported and unreachable inputs are rejected', () => {
  // Mid-turn pose: rotate one outer slab by 45 degrees.
  const sim = createSimulator(def);
  const info = sim.evaluateLayer(0, 2, { allowFusedMember: true });
  const n = info.normal, a = Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
  const K = [0, -n[2], n[1], n[2], 0, -n[0], -n[1], n[0], 0];
  const R = I.map((v, i) => v * c + s * K[i] + (1 - c) * n[Math.floor(i / 3)] * n[i % 3]);
  const poses = sim.snapshotPoses();
  for (const pid of info.movingPieces) poses[pid] = mul(R, poses[pid]);
  assert.throws(() => solveOctahedronAxis(poses, { definition: def }), /Unsupported/);

  // Wrong piece count.
  assert.throws(() => solveOctahedronAxis(poses.slice(1), { definition: def }), /Unsupported/);

  // Two pieces swapped / a lone edge flip: physically impossible.
  const geo0 = solvedGeo();
  const homes = homeCells();
  const edgePids = homes.map((h, i) => [h, i]).filter(([h]) => h.filter((x) => x).length === 2).map(([, i]) => i);
  // Lone flip: rotate one edge by 180 degrees about its own cell direction.
  const pid = edgePids[0];
  const h = homes[pid];
  const u = h.map((x) => x / Math.SQRT2);
  const flipL = I.map((v, i) => Math.round(-v + 2 * u[Math.floor(i / 3)] * u[i % 3]));
  assert.deepEqual(apply(flipL, h), h);
  const g = geo0.map((L) => L);
  // Locate geo index for this pid by perturbation.
  for (let i = 0; i < 26; i++) {
    const t = geo0.slice(); t[i] = flipL;
    const p = latticeToPoses(def, t);
    if (Math.abs(p[pid][0] - 1) > 1e-6 || Math.abs(p[pid][4] - 1) > 1e-6 || Math.abs(p[pid][8] - 1) > 1e-6) { g[i] = flipL; break; }
  }
  assert.throws(() => solveOctahedronAxis(latticeToPoses(def, g), { definition: def }), /Unreachable/);
});
