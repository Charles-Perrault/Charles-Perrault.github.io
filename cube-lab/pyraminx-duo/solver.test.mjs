import assert from 'node:assert/strict';
import { apply, duoCornerContains, home, isSolved, moves, PyraminxDuo, tiles } from './model.mjs';
import { solutionTable, solvePyraminxDuo } from './solver.mjs';

assert.equal(tiles.length, 16);
assert.equal(tiles.filter(tile => tile.corner === null).length, 4);
for (const action of moves) {
  const count = tiles.filter((_, id) => duoCornerContains(action.corner, id)).length;
  assert.equal(count, 6, 'one corner’s three stickers and three centers move');
  assert.deepEqual(apply(apply(apply(home, action), action), action), home);
  assert.deepEqual(apply(apply(home, action), {...action, direction:-action.direction}), home);
}
const counts = [0,0,0,0,0];
for (const {state, moves: optimal} of solutionTable().values()) {
  const actual = solvePyraminxDuo(state);
  assert.equal(actual.length, optimal.length);
  assert.ok(isSolved(actual.reduce(apply, state)));
  counts[actual.length]++;
}
assert.deepEqual(counts, [1,8,48,188,79]); // Jaap's independently enumerated histogram.
const invalid = home.slice();
[invalid[0], invalid[4]] = [invalid[4], invalid[0]];
assert.throws(() => solvePyraminxDuo(invalid), /Unreachable/);
const puzzle = new PyraminxDuo();
for (const move of puzzle.scramble(() => 0.52)) puzzle.turn(move);
assert.ok(!puzzle.solved);

let messages = [];
globalThis.self = {postMessage: message => messages.push(message)};
await import('./worker.mjs');
self.onmessage({data:puzzle.snapshot()});
assert.deepEqual(messages.filter(x => 'fraction' in x).map(x => x.fraction), [0,1]);
for (const move of messages.at(-1).moves) puzzle.turn(move);
assert.ok(puzzle.solved);
messages = [];
self.onmessage({data:invalid});
assert.match(messages.at(-1).error, /Unreachable/);
console.log('All 324 Pyraminx Duo states solved optimally, with geometry move count, parity and worker tests.');
