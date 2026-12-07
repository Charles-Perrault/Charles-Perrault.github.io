import assert from 'node:assert/strict';
import test from 'node:test';
import { centerSlots, cornerSlots, createState, edgeSlots, isSolved, moves, rotate, scramble, stickers, turn, vertices } from './model.mjs';
import { solveJing, statistics } from './solver.mjs';

test('the four cuts form a 14-piece Jing, not a Pyraminx with separate tips', () => {
  assert.equal(stickers.length, 28);
  assert.deepEqual([cornerSlots.length, edgeSlots.length, centerSlots.length], [4, 6, 4]);
  assert.ok([0, 1, 2, 3].every(face => stickers.filter(item => item.face === face).length === 7));
  for (const move of moves) {
    const { axis, direction, map } = move;
    const state = createState();
    assert.ok(turn(state, move));
    assert.equal(cornerSlots.filter(slots => slots.some(i => state[i] !== i)).length, 1);
    assert.equal(edgeSlots.filter(slots => slots.some(i => state[i] !== i)).length, 3);
    assert.equal(centerSlots.filter(i => state[i] !== i).length, 3);
    assert.equal(state.filter((i, slot) => i !== slot).length, 12);
    for (const [target, source] of map.entries()) {
      if (source === target) continue;
      const a = stickers[source].polygon, b = stickers[target].polygon;
      const mapped = a.map(point => rotate(point, vertices[axis], -direction * 2 * Math.PI / 3));
      assert.equal(a.length, b.length);
      assert.ok(mapped.every(p => b.some(q => Math.hypot(...p.map((value, dim) => value - q[dim])) < 1e-8)));
    }
    turn(state, move);
    turn(state, move);
    assert.ok(isSolved(state));
  }
});
test('complete published Halpern–Meier/Jing position and shortest-distance histogram', () => {
  // https://www.jaapsch.net/puzzles/pyraminx.htm
  assert.deepEqual(statistics(), {
    positions: 3732480, maximum: 12,
    histogram: [1, 8, 48, 288, 1728, 10128, 57780, 305483, 1239266, 1879631, 237320, 778, 21],
  });
});
test('250 independent snapshots solve legally and exactly in at most 12 turns', () => {
  for (let seed = 1; seed <= 250; seed++) {
    let word = seed;
    const random = () => ((word = (Math.imul(word, 1664525) + 1013904223) >>> 0) / 4294967296);
    const state = createState();
    for (const move of scramble(random, 30 + seed % 100)) assert.ok(turn(state, move));
    const input = state.slice(), solution = solveJing(input);
    assert.deepEqual(input, state);
    assert.ok(solution.length <= 12);
    for (const move of solution) assert.ok(turn(state, move));
    assert.ok(isSolved(state), 'incorrect for seed ' + seed);
  }
});
test('worker receives a clone and rejects a lone center swap', async () => {
  const messages = [];
  globalThis.self = { postMessage: message => messages.push(message) };
  try {
    await import('./worker.mjs');
    const state = createState();
    for (const move of [{axis:0, direction:1}, {axis:2, direction:-1}, {axis:1, direction:1}]) turn(state, move);
    self.onmessage({ data: { state: structuredClone(state) } });
    for (const move of messages.at(-1).moves) assert.ok(turn(state, move));
    assert.ok(isSolved(state));
    const [i,j] = centerSlots;
    [state[i], state[j]] = [state[j], state[i]];
    self.onmessage({ data: { state } });
    assert.match(messages.at(-1).error, /invalid|not reachable/i);
  } finally {
    delete globalThis.self;
  }
});
