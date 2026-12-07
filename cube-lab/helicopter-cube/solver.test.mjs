import assert from 'node:assert/strict';
import { applyPose, colorsAtSlots, cubePoses, cubeSlots, edges, isSolved, legalMove,
  move, optionsAt, parts, scramble, solved, tiles, turn } from './model.mjs';
import { shapeKey } from './shape.mjs';
import { solveHelicopter } from './solver.mjs';

const initial = cubePoses();
assert.equal(tiles.length, 48);
assert.equal(parts.filter(piece => piece.kind === 'corner').length, 8);
assert.equal(parts.filter(piece => piece.kind === 'center').length, 24);
assert.deepEqual(colorsAtSlots(initial), solved);
assert.throws(() => solveHelicopter({}), /Invalid Helicopter Cube snapshot/);

let state = initial;
for (let i = 0; i < 120; i++) {
  const edge = i % edges.length, next = turn(colorsAtSlots(state), edge);
  state = move(state, {edge, angle: Math.PI});
  assert.deepEqual(colorsAtSlots(state), next, 'straight-cut half turn agrees with labeled slots');
}
const halfTurn = ({angle}) => Math.abs(Math.cos(angle / 2)) < 1e-7;
let trueJumbles = 0, blockedCuts = 0, mixedSolutions = 0;
for (const jumble of [false, true]) for (let seed = 1; seed <= 20; seed++) {
  let x = seed;
  const random = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const word = scramble(initial, 28 + seed * 2, random, jumble);
  const pos = word.reduce(move, initial);
  const input = structuredClone(pos);
  if (!cubeSlots(pos)) trueJumbles++;
  const blocked = edges.findIndex((_, edge) => optionsAt(pos, edge).length === 0);
  if (blocked >= 0) {
    blockedCuts++;
    assert.throws(() => move(pos, {edge: blocked, angle: Math.PI}), /Blocked Helicopter Cube turn/);
  }
  const solution = solveHelicopter(input);
  assert.deepEqual(input, pos, 'solver does not mutate input snapshot');
  if (!jumble) assert.ok(solution.every(halfTurn));
  else if (solution.some(command => !halfTurn(command))) mixedSolutions++;
  const final = solution.reduce((model, command) => {
    assert.ok(legalMove(model, command), 'worker only returns legal moves');
    return move(model, command);
  }, input);
  assert.ok(cubeSlots(final) && isSolved(colorsAtSlots(final)));
}
assert.ok(trueJumbles >= 15 && blockedCuts >= 15 && mixedSolutions >= 15);
console.log('40 snapshot-only solves replayed: 20 aligned and 20 generated with jumbling enabled.');

// Compare straight-cut legality against Matt Galla/Jaap Scherphuis's exhaustive
// count after quotienting all rotations and reflections; this is not a color BFS.
const known = new Set([shapeKey(initial)]), queue = [initial];
for (const item of queue) for (const edge of edges.keys()) for (const prepared of optionsAt(item, edge)) {
  const state = applyPose(item, prepared), key = shapeKey(state);
  if (known.has(key)) continue;
  known.add(key);
  queue.push(state);
}
assert.equal(known.size, 14098);
console.log('Exact shape graph covers all 14,098 published symmetry classes.');

let messages = [];
globalThis.self = {postMessage: message => messages.push(message)};
await import('./worker.mjs');
self.onmessage({data: state});
const workerSolution = messages.at(-1).moves;
assert.ok(Array.isArray(workerSolution));
assert.equal(messages.at(-2).fraction, 1);
assert.ok(isSolved(colorsAtSlots(workerSolution.reduce(move, state))));
messages = [];
self.onmessage({data: {}});
assert.match(messages.at(-1).error, /Invalid Helicopter Cube snapshot/);
console.log('Worker progress, completion, legal replay and invalid-input handling verified.');
