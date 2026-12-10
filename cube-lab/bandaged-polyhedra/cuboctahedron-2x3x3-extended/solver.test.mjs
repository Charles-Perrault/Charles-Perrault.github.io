// Tests for the state-only Cuboctahedron 2x3x3 Extended solver.
// Run: node --test cube-lab/bandaged-polyhedra/cuboctahedron-2x3x3-extended/solver.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { getStaticPuzzle } from '../puzzles.mjs';
import { createSimulator } from '../engine.mjs';
import { getSolverTables, importPoses, solveFromPoses, describeTables, PUZZLE_ID } from './solver.mjs';

const def = getStaticPuzzle(PUZZLE_ID);
const tables = getSolverTables(def);

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
// Held-out seeds: fresh entropy every run (logged so a failure can be reproduced).
const HELD_OUT_SEEDS = Array.from({ length: 4 }, () => randomBytes(4).readUInt32LE(0));

// A scrambled state reduced to piece poses only, passed through JSON as an import/export would be.
function exportedScramble(rng, length) {
  const s = createSimulator(def);
  s.scramble(length, rng);
  return JSON.parse(JSON.stringify(s.snapshotPoses()));
}

// Fresh simulator holding the imported poses and no history.
function freshFromPoses(poses) {
  const f = createSimulator(def);
  poses.forEach((m, i) => { f.poses[i] = [...m]; });
  assert.equal(f.moveCount, 0);
  return f;
}

function replay(poses, moves) {
  const f = freshFromPoses(poses);
  for (const m of moves) {
    const info = f.evaluateLayer(m.axis, m.layer, { allowFusedMember: true });
    assert.ok(info.legal, `illegal move ${m.label}: ${info.reason}`);
    f.applyMove(m, { recordHistory: false });
  }
  return f;
}

const isGoal = (poses) => {
  const { coord } = importPoses(tables, poses);
  return tables.model.G.some((_, g) => tables.coords.every((c, k) => c.goalSets[g].has(coord[k])));
};

test('model is derived from the shared definition and keeps the dynamic half/quarter cut stack', () => {
  const d = describeTables(tables);
  assert.equal(d.rotations, 8);
  assert.equal(d.slots, 36);
  assert.deepEqual(d.coordinates, [40320, 40320]);
  // Red-only centres are goal-irrelevant; corner/edge orbits are relevant.
  assert.deepEqual(d.orbits.map((o) => o.relevant).filter((x) => !x).length, 2);
  // Engine: X/Y half turns, Z quarter turns.
  assert.deepEqual(def.axes.map((a) => a.layerAngles[0]), [Math.PI, Math.PI, Math.PI / 2]);
});

test('slot model predicts every engine move, including cap membership after side half-turns', () => {
  const rng = lcg(0xC0FFEE);
  const s = createSimulator(def);
  const slotsOf = () => importPoses(tables, s.snapshotPoses()).pieceSlots;
  const capSizes = () => s.listLegalMoves().filter((m) => m.axis === 2).map((m) => m.movingCount);
  assert.deepEqual(capSizes(), [9, 17]);
  s.applyMove({ axis: 0, layer: 0, dir: 1 });
  assert.deepEqual(capSizes(), [12, 14]);
  s.reset();
  const seenCaps = new Set();
  for (let step = 0; step < 400; step++) {
    const legal = s.listLegalMoves({ includeInverse: true });
    assert.equal(legal.length, 16, 'legal move set is constant (no plane ever blocks)');
    seenCaps.add(capSizes().join('/'));
    const before = slotsOf();
    for (const em of tables.model.engineMoves) {
      const info = s.evaluateLayer(em.axis, em.layer, { allowFusedMember: true });
      // Moving pieces predicted from slots must equal the engine's moving set.
      const inSlab = before.map((sl, p) => [p, sl]).filter(([, sl]) => {
        const c = tables.model.slots[sl];
        const center = [c[0] / 3, c[1] / 3, (c[2] + 0.5) / 3];
        const dd = center.reduce((acc, x, k) => acc + x * em.normal[k], 0);
        return dd > em.low && dd < em.high;
      }).map(([p]) => p);
      assert.deepEqual(inSlab, info.movingPieces);
    }
    const pick = legal[Math.floor(rng() * legal.length)];
    const em = tables.model.engineMoves.find((m) => m.axis === pick.axis && m.layer === pick.layer &&
      (m.dir === pick.dir || pick.angle > Math.PI - 1e-6)); // a half turn is the same either way
    s.applyMove(pick);
    const after = slotsOf();
    assert.deepEqual(after, before.map((sl) => em.slotPerm[sl]));
  }
  assert.ok(seenCaps.size >= 3, `cap membership varies: ${[...seenCaps]}`);
});

test('solver goal predicate agrees with engine isSolved (same-or-opposite colour directions)', () => {
  const s = createSimulator(def);
  assert.ok(isGoal(s.snapshotPoses()));
  // Whole-puzzle rotations keep the goal.
  for (const l of [0, 1, 2]) s.applyMove({ axis: 0, layer: l, dir: 1 });
  s.applyMove({ axis: 2, layer: 0, dir: 1 });
  s.applyMove({ axis: 2, layer: 1, dir: 1 });
  assert.ok(s.isSolved());
  assert.ok(isGoal(s.snapshotPoses()));
  // Random walk agreement, plus states reached by the solver.
  const rng = lcg(424242);
  s.reset();
  for (let step = 0; step < 3000; step++) {
    const legal = s.listLegalMoves({ includeInverse: true });
    s.applyMove(legal[Math.floor(rng() * legal.length)], { recordHistory: false });
    assert.equal(isGoal(s.snapshotPoses()), s.isSolved());
  }
  // Look-alike single-sticker edges may end swapped: still the engine's goal.
  const rng2 = lcg(HELD_OUT_SEEDS[2]);
  for (let i = 0; i < 20; i++) {
    const poses = exportedScramble(rng2, 80);
    const f = replay(poses, solveFromPoses(poses, { def }).moves);
    assert.ok(f.isSolved() && isGoal(f.snapshotPoses()));
  }
});

test('solutions are optimal on short states (checked by independent engine BFS)', () => {
  // Engine-only BFS over all 16 listed moves, goal = isSolved; independent of solver tables.
  function engineOptimal(poses, maxDepth) {
    const key = (ps) => ps.map((m) => m.map((x) => Math.round(x)).join(',')).join(';');
    let frontier = [poses];
    const seen = new Set([key(poses)]);
    if (freshFromPoses(poses).isSolved()) return 0;
    for (let d = 1; d <= maxDepth; d++) {
      const next = [];
      for (const ps of frontier) {
        const f = freshFromPoses(ps);
        for (const m of f.listLegalMoves({ includeInverse: true })) {
          const g = freshFromPoses(ps);
          g.applyMove(m, { recordHistory: false });
          const snap = g.snapshotPoses();
          const k = key(snap);
          if (seen.has(k)) continue;
          seen.add(k);
          if (g.isSolved()) return d;
          next.push(snap);
        }
      }
      frontier = next;
    }
    return Infinity;
  }
  const rng = lcg(HELD_OUT_SEEDS[0]);
  for (let i = 0; i < 12; i++) {
    const poses = exportedScramble(rng, 1 + (i % 4));
    const r = solveFromPoses(poses, { def });
    assert.ok(r.solved && r.optimal);
    assert.ok(replay(poses, r.moves).isSolved());
    assert.equal(r.moveCount, engineOptimal(poses, 4), `seed ${HELD_OUT_SEEDS[0]} case ${i}`);
  }
});

test('held-out imported states: legal replay reaches the true goal, short and fast', () => {
  const lengths = []; const times = [];
  for (const seed of HELD_OUT_SEEDS) {
    const rng = lcg(seed);
    for (let i = 0; i < 25; i++) {
      const poses = exportedScramble(rng, 20 + Math.floor(rng() * 200));
      const t0 = performance.now();
      const r = solveFromPoses(poses, { def, timeLimitMs: 30000 });
      times.push(performance.now() - t0);
      assert.ok(r.solved, `seed ${seed} case ${i}: ${r.reason}`);
      assert.ok(r.optimal, `seed ${seed} case ${i} fell back to weighted search`);
      const f = replay(poses, r.moves);
      assert.ok(f.isSolved(), `seed ${seed} case ${i}: replay did not reach goal`);
      lengths.push(r.moveCount);
    }
  }
  assert.ok(Math.max(...lengths) <= 20, `max length ${Math.max(...lengths)}`);
  assert.ok(Math.max(...times) < 5000, `max time ${Math.max(...times)}`);
  console.log(`held-out seeds ${HELD_OUT_SEEDS.join(',')}: n=${lengths.length} ` +
    `moves mean=${(lengths.reduce((a, b) => a + b, 0) / lengths.length).toFixed(2)} max=${Math.max(...lengths)}; ` +
    `ms max=${Math.max(...times).toFixed(1)}`);
});

test('solver reads only poses: history and moveCount are irrelevant', () => {
  const rng = lcg(HELD_OUT_SEEDS[1] ^ 0x5a5a5a5a);
  const s = createSimulator(def);
  s.scramble(60, rng);
  const withHistory = solveFromPoses(s.snapshotPoses(), { def });
  const poses = s.snapshotPoses();
  const blank = freshFromPoses(poses);
  const noHistory = solveFromPoses(blank.snapshotPoses(), { def });
  assert.deepEqual(noHistory.moves, withHistory.moves);
  assert.ok(replay(poses, noHistory.moves).isSolved());
});

test('already-solved and rotated-solved states need no moves; invalid imports are rejected', () => {
  const s = createSimulator(def);
  assert.equal(solveFromPoses(s.snapshotPoses(), { def }).moveCount, 0);
  for (const l of [0, 1, 2]) s.applyMove({ axis: 1, layer: l, dir: 1 });
  assert.equal(solveFromPoses(s.snapshotPoses(), { def }).moveCount, 0);

  const base = createSimulator(def).snapshotPoses();
  const tilted = base.map((m) => [...m]);
  const c = Math.cos(0.3), sn = Math.sin(0.3);
  tilted[0] = [c, -sn, 0, sn, c, 0, 0, 0, 1];
  assert.throws(() => solveFromPoses(tilted, { def }), /not a reachable lattice rotation/);
  assert.throws(() => solveFromPoses(base.slice(1), { def }), /Expected 26/);
  // Two outer (top) corners swapped, each in a legal pose for its slot: unreachable (the joint
  // inner/outer corner configuration is outside the 40,320 reachable ones).
  const swapped = base.map((m) => [...m]);
  const pa = 17, pb = 18;
  const gx = tables.model.G.findIndex((g, k) => tables.model.slotAfter[pa][k] === tables.model.homeSlot[pb]);
  const gy = tables.model.G.findIndex((g, k) => tables.model.slotAfter[pb][k] === tables.model.homeSlot[pa]);
  swapped[pa] = [...tables.model.G[gx]];
  swapped[pb] = [...tables.model.G[gy]];
  assert.throws(() => solveFromPoses(swapped, { def }), /unreachable/);
});
