import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, apply, canFlip, isSolved, planScramble, validate, decode } from './model.mjs';
import { solve, buildTable } from './solver.mjs';
test('the ring can rotate while keeping the center fixed; the fixed slice is blocked by an uncut wedge', () => {
  const moved = apply(HOME, 2);
  assert.equal(moved.cap, HOME.cap);
  assert.equal(canFlip(moved), false);
  assert.throws(() => apply(moved, 0), /Line up/);
  assert.deepEqual(apply(moved, 10), HOME);
  const shifted = apply(HOME, 1);
  assert.equal(canFlip(shifted), true);
  assert.notDeepEqual(shifted.ring, HOME.ring);
});
test('a slice reverses and flips one half and exchanges center cap colors', () => {
  const flipped = apply(HOME, 0);
  assert.deepEqual(flipped.ring, [11,10,10,9,8,8,4,4,5,6,6,7]);
  assert.equal(flipped.cap, 1);
  assert.deepEqual(apply(flipped, 0), HOME);
});
test('state-only exact solver replays a representative sample of deeply scrambled states', () => {
  const table = buildTable();
  assert.equal(table.size, 480);
  let diameter=0;
  for (const key of table.keys()) {
    const state=decode(key), moves=solve(state);
    assert.ok(isSolved(moves.reduce(apply,state)));
    diameter=Math.max(diameter,moves.length);
  }
  assert.equal(diameter,12);
  let seed = 0;
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 80; i++) {
    const scrambled = planScramble(HOME, 50, next).reduce(apply, HOME);
    assert.equal(isSolved(scrambled), false);
    const snapshot = JSON.parse(JSON.stringify(scrambled));
    assert.ok(isSolved(solve(snapshot).reduce(apply, scrambled)));
  }
});
test('malformed and unreachable state snapshots are distinguished', () => {
  assert.throws(() => validate({ ring: Array(12).fill(0), cap: 1 }), /invalid/i);
  assert.throws(() => solve({...HOME, cap: 1}), /unreachable/i);
});
