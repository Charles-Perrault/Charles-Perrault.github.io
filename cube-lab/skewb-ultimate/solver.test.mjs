import assert from 'node:assert/strict';
import test from 'node:test';
import { apply, pieces, stickers, corners, home, isSolved, scramble } from './model.mjs';
import { solveUltimate, statistics } from './solver.mjs';

test('both complete pattern tables match the physical puzzle constraints', () => {
  const { cornerPatterns, centerPatterns } = statistics();
  assert.equal(cornerPatterns, 8748);
  assert.equal(centerPatterns, 11520);
  assert.equal(cornerPatterns * centerPatterns, 100_776_960);
});

test('solve labeled, history-free positions within the known diameter', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let s = seed;
    const random = () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 2 ** 32);
    const state = scramble(45, random).reduce((a, { axis, direction }) => apply(a, axis, direction), home);
    const plan = solveUltimate(Array.from(state));
    assert.ok(plan.length <= 14);
    assert.ok(isSolved(plan.reduce((a, { axis, direction }) => apply(a, axis, direction), state)));
  }
});

function flip(state, piece) {
  for (const sides of [4,5]) {
    const [i,j] = piece.filter(id => stickers[id].polygon.length === sides);
    [state[i],state[j]] = [state[j],state[i]];
  }
}
const centerPieces = pieces.filter(piece => piece.length === 4);

test('two flipped centers require real moves even when every piece is in place', () => {
  const state = home.slice();
  flip(state, centerPieces[0]);
  flip(state, centerPieces[1]);
  assert.ok(corners.every(i => state[i] === home[i]));
  assert.equal(state.filter((c,i) => c !== home[i]).length, 8);
  const solution = solveUltimate(state);
  assert.ok(solution.length > 0);
  assert.ok(isSolved(solution.reduce((a, { axis, direction }) => apply(a, axis, direction), state)));
});

test('reject a single physically flipped center without changing any corners', () => {
  const state = home.slice();
  flip(state, centerPieces[0]);
  assert.ok(corners.every(i => state[i] === home[i]));
  assert.throws(() => solveUltimate(state), /not reachable/);
});
