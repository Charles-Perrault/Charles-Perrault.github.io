import assert from 'node:assert/strict';
import test from 'node:test';
import { faces, Octahedron, scrambleMoves } from '../fto/puzzle.mjs';
import { diamondStatistics, solveDiamond } from './solver.mjs';

test('exact Diamond distance distribution, including 15 positions at depth 10', () => {
  // Jaap Scherphuis, https://www.jaapsch.net/puzzles/diamond.htm
  assert.deepEqual(diamondStatistics(), {
    positions: 138240, maximum: 10, histogram: [1, 8, 48, 288, 1632, 8568, 36114, 74799, 16547, 220, 15],
  });
});
test('all eight 120° cuts have order 3 and move exactly half the 14 physical pieces', () => {
  for (let axis = 0; axis < faces.length; axis++) {
    const p = new Octahedron(2), ids = Uint8Array.from(p.state, (_, i) => i);
    p.state.set(ids);
    p.turn(axis);
    // Three four-sticker corners plus three travelling centers. The fourth
    // center rotates in place but its one triangle has no visible orientation.
    assert.equal(p.state.filter((id, i) => id !== ids[i]).length, 15);
    p.turn(axis); p.turn(axis);
    assert.deepEqual(p.state, ids);
  }
});
test('160 eight-side random snapshots replay legally within 10 moves', () => {
  for (let seed = 1; seed <= 160; seed++) {
    const p = new Octahedron(2);
    let word = seed;
    const random = () => ((word = (Math.imul(word, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (const { axis, layer, direction } of scrambleMoves(2, random, false, 25 + seed)) p.turn(axis, layer, direction);
    const state = p.state.slice(), answer = solveDiamond(state);
    assert.deepEqual(state, p.state);
    assert.ok(answer.length <= 10);
    for (const { axis, layer, direction } of answer) p.turn(axis, layer, direction);
    assert.ok(p.solved, 'wrong answer for seed ' + seed);
  }
});
test('worker uses a snapshot only and rejects unreachable color arrays', async () => {
  const messages = [];
  globalThis.self = { postMessage: data => messages.push(data) };
  try {
    await import('./worker.mjs');
    const p = new Octahedron(2);
    p.turn(5); p.turn(7); p.turn(3); p.turn(1);
    self.onmessage({ data: { state: structuredClone(p.state) } });
    for (const { axis, layer, direction } of messages.at(-1).moves) p.turn(axis, layer, direction);
    assert.ok(p.solved);
    self.onmessage({ data: { state: new Uint8Array(32) } });
    assert.match(messages.at(-1).error, /not in a reachable orientation/);
  } finally {
    delete globalThis.self;
  }
});
