import assert from 'node:assert/strict';
import test from 'node:test';
import { bandages, canTurn, createState, inverseMove, isSolved, legalMoves, moves, scramble, stickers, turn } from './model.mjs';
import { DIAMETER_HTM, distanceHistogram, REACHABLE, solveBiCube } from './solver.mjs';

test('canonical mechanical layout opens U, R, F only', () => {
  assert.deepEqual(bandages.map(g => g.length), [...Array(11).fill(2), 3]);
  const state = createState();
  assert.deepEqual([...new Set(legalMoves(state).map(move => move.face))], ['U', 'R', 'F']);
  for (const move of moves) {
    const draft = state.slice(), legal = ['U', 'R', 'F'].includes(move.face);
    assert.equal(turn(draft, move), legal);
    if (legal) {
      assert.equal(turn(draft, inverseMove(move)), true);
      assert.equal(isSolved(draft), true);
    } else assert.deepEqual(draft, state);
  }
});

test('complete optimal face-turn histogram matches Scherphuis for all 29 depths', () => {
  const histogram = distanceHistogram();
  assert.deepEqual(histogram, [1, 9, 24, 54, 102, 168, 296, 583, 996, 1817, 3196, 5739, 9785,
    17075, 29279, 48552, 77828, 115384, 155444, 179617, 172952, 133159, 82486,
    43199, 19613, 7781, 2833, 747, 81]);
  assert.equal(histogram.reduce((sum, count) => sum + count), REACHABLE);
  assert.equal(histogram.length - 1, DIAMETER_HTM);
});

test('250 seeded independent sticker snapshots replay exactly using legal turns', () => {
  for (let seed = 1; seed <= 250; seed++) {
    let rng = seed;
    const random = () => ((rng = Math.imul(rng, 1664525) + 1013904223 >>> 0) / 2 ** 32);
    const state = createState();
    const sequence = scramble(state, seed % 100 + 1, random);
    for (const move of sequence) assert.ok(turn(state, move));
    const snapshot = Array.from(state);
    const solution = solveBiCube(snapshot);
    assert.ok(solution.length <= DIAMETER_HTM);
    for (const move of solution) assert.ok(turn(state, move));
    assert.ok(isSolved(state));
    assert.deepEqual(solveBiCube(createState()), []);
  }
});

test('rejects malformed stickers and a split or mirror-impossible glued state', () => {
  assert.throws(() => solveBiCube([]), /Invalid/);
  const state = createState();
  const indices = stickers.flatMap(({ position }, i) => position.join() === '1,1,1' ? [i] : []);
  [state[indices[0]], state[indices[1]]] = [state[indices[1]], state[indices[0]]];
  assert.throws(() => solveBiCube(state), /cannot be reached/);
  const illegal = createState();
  moves.find(move => move.label === 'L').map.forEach((dst, src) => { illegal[dst] = src; });
  assert.equal(canTurn(createState(), 'L'), false);
  assert.throws(() => solveBiCube(illegal), /cannot be reached/);
});
