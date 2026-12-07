import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Octahedron, scrambleMoves } from './puzzle.mjs';
import { completeSolution } from './complete-solver.mjs';
import { solvePosition } from './solve-worker.mjs';

function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function apply(model, moves) {
  for (const { axis, layer, direction } of moves) model.turn(axis, layer, direction);
}
function scramble(size, length, seed) {
  const model = new Octahedron(size);
  apply(model, scrambleMoves(size, seeded(seed), false, length));
  assert.equal(model.solved, false);
  return model;
}
test('FTO plans and replays seeded 60–180 turn scrambles from sticker state', async () => {
  for (const [size, cases] of [[3, 30], [4, 6], [5, 6], [6, 3], [7, 3], [8, 2], [12, 2], [21, 1], [30, 1]]) {
    for (let i = 0; i < cases; i++) {
      const n = i + 1;
      const puzzle = scramble(size, 60 + 12 * (n % 11), 7001 * size + 53 * n);
      const original = puzzle.state.slice(), progress = [];
      const plan = await solvePosition(size, puzzle.state, (status, fraction) => {
        assert.ok(status);
        if (fraction !== undefined) progress.push(fraction);
      });
      assert.deepEqual(puzzle.state, original);
      assert.ok(plan.length);
      apply(puzzle, plan);
      assert.equal(puzzle.solved, true, `size ${size}, scramble ${n}`);
      assert.equal(progress[0], 0);
      assert.equal(progress.at(-1), 1);
      assert.ok(progress.every((value, at) => value >= (progress[at - 1] ?? 0) && value <= 1));
    }
  }
});
test('exact fallback is history-free and handles parallel inner slices', () => {
  const puzzle = new Octahedron(5), depth = [];
  apply(puzzle, [{axis: 3, layer: 2, direction: -1}, {axis: 3, layer: 1, direction: 1},
    {axis: 5, layer: 2, direction: 1}, {axis: 2, layer: 1, direction: -1}]);
  const original = puzzle.state.slice();
  const plan = completeSolution(5, original, phase => depth.push(phase));
  assert.ok(depth.length);
  assert.ok(plan.length <= 4);
  apply(puzzle, plan);
  assert.equal(puzzle.solved, true);
});
test('solved position and four-turn shortcut do not plan a constructive solve', async () => {
  const model = new Octahedron(3);
  assert.deepEqual(await solvePosition(3, model.state), []);
  const puzzle = scramble(3, 4, 456);
  const plan = await solvePosition(3, puzzle.state, () => assert.fail('Unexpected planning'));
  assert.ok(plan.length <= 4);
  apply(puzzle, plan);
  assert.equal(puzzle.solved, true);
});
test('malformed snapshots finish with a validation error', async () => {
  const model = new Octahedron(3);
  await assert.rejects(solvePosition(3, [0]), /sticker count/);
  model.state[0] = 8;
  await assert.rejects(solvePosition(3, model.state), /sticker color/);
  model.state[0] = 1;
  await assert.rejects(solvePosition(3, model.state), /unbalanced/);
});
