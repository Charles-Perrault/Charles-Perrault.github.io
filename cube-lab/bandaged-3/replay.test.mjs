import assert from 'node:assert/strict';
import test from 'node:test';
import { bandages, canTurn, createState, inverseMove, isSolved, legalMoves, scramble, turn } from './model.mjs';
import { bandagedStatistics, solveBandaged } from './solver.mjs';

const rng = seed => () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);

test('solved Hidetoshi stripe has three distinct two-cubie bonds, and only D, R, F turn', () => {
  assert.deepEqual(bandages, [
    [[1, 1, 1], [1, 0, 1]], [[-1, -1, 1], [0, -1, 1]], [[1, -1, -1], [1, -1, 0]],
  ]);
  const state = createState();
  assert.deepEqual([...new Set(legalMoves(state).map(move => move.face))], ['D', 'R', 'F']);
  assert.equal(turn(state, 'U'), false);
  assert.ok(isSolved(state));
  const legal = legalMoves(state);
  for (const move of legal) {
    assert.ok(turn(state, move));
    assert.ok(canTurn(state, inverseMove(move)));
    assert.ok(turn(state, inverseMove(move)));
    assert.ok(isSolved(state));
  }
  assert.equal(turn(state, { face: 'F', turns: 7 }), false);
});

test('enumerates the quotient and its full home-pose group', () => {
  assert.deepEqual(solveBandaged(createState()), []);
  const data = bandagedStatistics();
  assert.equal(data.poses, 7776);
  assert.equal(data.independent, 6);
  assert.equal(data.fiberSize, 451480780800n);
  assert.equal(data.positions, 3510714551500800n);
  assert.ok(data.upperBound < 300);
  console.log('Graph/stabilizer statistics', data);
});

test('history-free solves replay exactly on 100 independently scrambled snapshots', () => {
  let maximum = 0, total = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const state = createState();
    for (const move of scramble(state, 100 + seed, rng(seed))) assert.ok(turn(state, move));
    assert.equal(isSolved(state), false);
    const input = Array.from(state);
    const solution = solveBandaged(input);
    assert.deepEqual(Array.from(state), input, 'solver should not mutate snapshot');
    assert.ok(solution.length > 0 && solution.length <= bandagedStatistics().upperBound);
    maximum = Math.max(maximum, solution.length);
    total += solution.length;
    for (const move of solution) assert.ok(turn(state, move), `Illegal solution move: ${move.label} (seed ${seed})`);
    assert.ok(isSolved(state), `Seed ${seed} did not replay to solved`);
  }
  console.log(`100 history-free solves: average ${(total / 100).toFixed(1)}, max ${maximum} moves`);
});

test('worker accepts a structured-cloned state, reports verified progress and rejects malformed input', async () => {
  const messages = [];
  globalThis.self = { postMessage(data) { messages.push(data); } };
  try {
    await import('./worker.mjs');
    const state = createState();
    for (const move of scramble(state, 31, rng(42))) assert.ok(turn(state, move));
    self.onmessage({ data: { state: structuredClone(state) } });
    const path = messages.at(-1).moves;
    for (const move of path) assert.ok(turn(state, move));
    assert.ok(isSolved(state));
    assert.equal(messages.at(-2).progress.fraction, 1);
    self.onmessage({ data: { state: new Uint8Array(54) } });
    assert.match(messages.at(-1).error, /invalid/i);
  } finally {
    delete globalThis.self;
  }
});
