import test from 'node:test';
import assert from 'node:assert/strict';
import { Octahedron, scrambleMoves } from './puzzle.mjs';
import { plannedSolution, simplifyMoves } from './commutator-planner.mjs';
import { solvePosition } from './solve-worker.mjs';
import { shortSolution } from './short-solve.mjs';

function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function scrambled(size, seed) {
  const puzzle = new Octahedron(size);
  for (const { axis, layer, direction } of scrambleMoves(size, seeded(seed), false, Math.max(60, 30 * size))) {
    puzzle.turn(axis, layer, direction);
  }
  return puzzle.state.slice();
}

function replaySolves(size, state, moves) {
  const puzzle = new Octahedron(size);
  puzzle.state.set(state);
  for (const { axis, layer, direction } of moves) puzzle.turn(axis, layer, direction);
  return puzzle.solved;
}

test('commutator planner solves seeded state-only positions', () => {
  for (const size of [3, 4, 5, 6, 7, 8]) {
    for (const seed of [1, 2]) {
      const state = scrambled(size, 1000 * size + seed);
      const input = state.slice();
      const moves = plannedSolution(size, input);
      assert.ok(moves, `size ${size} seed ${seed}: no plan`);
      assert.deepEqual(input, state, 'input must not be mutated');
      assert.ok(replaySolves(size, state, moves), `size ${size} seed ${seed}: replay not solved`);
      for (const move of moves) assert.deepEqual(Object.keys(move).sort(), ['axis', 'direction', 'layer']);
    }
  }
});

test('worker dispatch returns verified, much shorter plans', async () => {
  const baselineMoves = { 6: 1248, 10: 3960 };
  for (const size of [6, 10]) {
    const state = scrambled(size, 77 + size);
    const moves = await solvePosition(size, state.slice(), () => {});
    assert.ok(replaySolves(size, state, moves));
    assert.ok(moves.length < 0.75 * baselineMoves[size], `size ${size}: ${moves.length} moves`);
  }
});

test('short search still finds every four-turn position and skips far ones', () => {
  const random = seeded(7);
  for (const size of [3, 4, 6]) {
    for (let k = 1; k <= 4; k++) {
      const puzzle = new Octahedron(size);
      for (const { axis, layer, direction } of scrambleMoves(size, random, false, k)) puzzle.turn(axis, layer, direction);
      const moves = shortSolution(size, puzzle.state.slice());
      if (puzzle.solved) continue;
      assert.ok(moves && moves.length <= k, `size ${size}, ${k} turns`);
      assert.ok(replaySolves(size, puzzle.state, moves));
    }
  }
  const start = performance.now();
  assert.equal(shortSolution(10, scrambled(10, 5)), null);
  assert.ok(performance.now() - start < 200, 'far positions skip the search');
});

test('simplifyMoves preserves the permutation and never lengthens', () => {
  const random = seeded(42);
  for (const size of [4, 5, 8]) {
    const raw = [];
    for (let i = 0; i < 400; i++) {
      const axis = Math.floor(random() * 8);
      const layer = 1 + Math.floor(random() * Math.floor(size / 2));
      raw.push({ axis, layer, direction: random() < 0.5 ? 1 : -1 });
      if (random() < 0.3) raw.push({ ...raw.at(-1), direction: -raw.at(-1).direction });
    }
    const a = new Octahedron(size), b = new Octahedron(size);
    for (const { axis, layer, direction } of raw) a.turn(axis, layer, direction);
    const short = simplifyMoves(raw);
    for (const { axis, layer, direction } of short) b.turn(axis, layer, direction);
    assert.deepEqual([...b.state], [...a.state]);
    assert.ok(short.length <= raw.length);
  }
});
