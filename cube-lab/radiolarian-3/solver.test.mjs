import assert from 'node:assert/strict';
import { radiolarian } from './model.mjs';
import { solveRadiolarian } from './solver.mjs';
for (let seed = 1; seed <= 50; seed++) {
  const state = radiolarian();
  let s = seed;
  const rand = () => ((s = (Math.imul(s,1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < seed * 3; i++) state.turn(state.moves[Math.floor(rand() * state.moves.length)], rand() < .5 ? 1 : -1);
  const before = state.identities.slice();
  const moves = solveRadiolarian(before);
  assert.deepEqual(state.identities, before);
  for (const {face, direction} of moves) state.turn(state.moves[face], direction);
  assert.ok(state.identities.every((id, slot) => id === slot), 'identity replay');
  assert.deepEqual(state.state, state.home);
}
console.log('50 Radiolarian III aligned-turn scrambles replayed to solved.');

const workerState = radiolarian();
for (const face of [2, 7, 16, 2, 11, 8, 4]) workerState.turn(workerState.moves[face], 1);
let messages = [];
globalThis.self = { postMessage: message => messages.push(message) };
await import('./solver-worker.mjs');
self.onmessage({ data: workerState.identities.slice() });
assert.ok(messages.every(message => !message.error));
const fractions = messages.filter(message => 'fraction' in message).map(message => message.fraction);
assert.ok(fractions.length > 1 && fractions.every((fraction, i) => i === 0 || fraction >= fractions[i - 1]));
assert.equal(fractions.at(-1), 1);
for (const {face, direction} of messages.at(-1).moves) workerState.turn(workerState.moves[face], direction);
assert.deepEqual(workerState.state, workerState.home);
messages = [];
self.onmessage({ data: new Uint16Array(1) });
assert.match(messages.at(-1).error, /Invalid Radiolarian snapshot/);
console.log('Worker reports monotonic planning progress, returns a verified solve, and rejects invalid input.');
