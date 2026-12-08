import test from 'node:test';
import assert from 'node:assert/strict';
import { applyQuarter, home, isSolved, scramble } from './model.mjs';
import { planLatch } from './solver.mjs';
test('full Latch Cube solves replay legally from 30 serialized random states', () => {
  const counts = [];
  for (let seed = 0; seed < 30; seed++) {
    let n = seed;
    const rng = () => ((n = Math.imul(1664525, n) + 1013904223 >>> 0) / 2 ** 32);
    let s = home();
    for (const m of scramble(s, 105, rng)) s = applyQuarter(s, m.face, m.direction);
    s = Uint8Array.from(JSON.parse(JSON.stringify([...s])));
    const { moves, coverage } = planLatch(s);
    for (const {face,direction} of moves) s = applyQuarter(s, face, direction);
    assert.ok(isSolved(s), 'seed ' + seed);
    assert.equal(coverage.edgeAssignments, 518400);
    assert.equal(coverage.cornerPermutations, 20160);
    assert.equal(coverage.twistRank, 7);
    counts.push(moves.length);
  }
  console.log({ medianQuarterTurns: counts.sort((a,b) => a-b)[counts.length >> 1], maxQuarterTurns: Math.max(...counts) });
  assert.ok(Math.max(...counts) <= 850, "Hold tested solution lengths under 850 legal quarters.");
});

test('checked imports reject mislabeled stickers and an impossible corner swap', () => {
  const invalidValue = Array.from(home());
  invalidValue[0] = 256;
  assert.throws(() => planLatch(invalidValue), /Invalid Latch Cube sticker snapshot/);
  const transposition = home();
  // Swap two whole top corners while preserving orientation.
  const a = [0, 36, 47], b = [2, 45, 11];
  for (let i = 0; i < 3; i++) [transposition[a[i]], transposition[b[i]]] = [transposition[b[i]], transposition[a[i]]];
  assert.throws(() => planLatch(transposition), /Unreachable Latch Cube color coordinate/);
});
