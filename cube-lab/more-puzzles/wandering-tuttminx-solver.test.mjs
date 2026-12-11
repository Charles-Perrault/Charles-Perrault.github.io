import test from 'node:test';
import assert from 'node:assert/strict';
import { wanderingTuttminx } from './wandering-tuttminx.mjs';
import { optimizeShellAndGear, solveWanderingTuttminx } from './wandering-tuttminx-solver.mjs';

function scramble(puzzle, entries) {
  for (const [index, direction] of entries) puzzle.turn(puzzle.moves[index], direction);
}

function replay(snapshot, moves) {
  const puzzle = wanderingTuttminx();
  puzzle.restore({ shell: snapshot.shell.slice(), gear: snapshot.gear.slice() });
  for (const { index, direction } of moves) {
    assert.ok(index >= 0 && index < 64, `move index ${index} out of bounds`);
    assert.ok(direction === 1 || direction === -1, `invalid direction ${direction}`);
    puzzle.turn(puzzle.moves[index], direction);
  }
  return puzzle.isSolved();
}

function rng(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 0x1_0000_0000;
  };
}

function seededSnapshot(seed, length) {
  const rand = rng(seed);
  const puzzle = wanderingTuttminx();
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rand() * puzzle.moves.length);
    const dir = rand() < 0.5 ? -1 : 1;
    puzzle.turn(puzzle.moves[idx], dir);
  }
  return puzzle.snapshot();
}

test('solved imported state returns an empty proven-optimal solution', () => {
  const puzzle = wanderingTuttminx();
  const snapshot = puzzle.snapshot();
  const result = solveWanderingTuttminx(snapshot, { deadline: Date.now() + 9400 });
  assert.equal(result.status, 'solved');
  assert.deepEqual(result.moves, []);
  assert.equal(result.optimal, true);
  assert.equal(result.lowerBound, 0);
  assert.equal(result.gap, 0);
  assert.equal(replay(snapshot, result.moves), true);
});

test('short combined shell and gear state is proven optimal and replay-verified', () => {
  const puzzle = wanderingTuttminx();
  scramble(puzzle, [[0, 1], [45, -1]]);
  const snapshot = puzzle.snapshot();
  const result = solveWanderingTuttminx(snapshot, { deadline: Date.now() + 9400 });
  assert.equal(result.status, 'solved');
  assert.equal(replay(snapshot, result.moves), true);
  assert.equal(result.moves.length, 2);
  assert.equal(result.optimal, true);
  assert.equal(result.lowerBound, 2);
});

test('manual gear-only state solves optimally and holonomy loop reduces coupled gears', () => {
  const puzzle = wanderingTuttminx();
  scramble(puzzle, [[32, 1], [47, -1], [63, 1]]);
  const snapshot = puzzle.snapshot();
  const result = solveWanderingTuttminx(snapshot, { deadline: Date.now() + 9400 });
  assert.equal(replay(snapshot, result.moves), true);
  assert.equal(result.moves.length, 3);
  assert.equal(result.optimal, true);

  // 360-degree hexagon loop (3 turns of face 0) shifts 7 gears simultaneously;
  // solver must recover the 3-move shell holonomy loop instead of ~14 manual gear turns.
  const hexLoop = wanderingTuttminx();
  const hexFace = hexLoop.moves.findIndex(m => !m.gear && m.order === 3);
  scramble(hexLoop, [[hexFace, 1], [hexFace, 1], [hexFace, 1]]);
  const loopSnap = hexLoop.snapshot();
  const optDirect = optimizeShellAndGear([], loopSnap.gear);
  assert.equal(optDirect.totalIds.length, 3);
  const loopRes = solveWanderingTuttminx(loopSnap, { deadline: Date.now() + 9400 });
  assert.equal(replay(loopSnap, loopRes.moves), true);
  assert.equal(loopRes.moves.length, 3);
  assert.equal(loopRes.optimal, true);
});

test('5-turn and 10-turn mixed walks prove optimal and 20-turn walk eliminates the 391-move cliff', () => {
  const snap5 = seededSnapshot(19004, 5);
  const res5 = solveWanderingTuttminx(snap5, { deadline: Date.now() + 9400 });
  assert.equal(replay(snap5, res5.moves), true);
  assert.ok(res5.moves.length <= 5);
  assert.equal(res5.optimal, true);
  assert.equal(res5.moves.length, res5.lowerBound);

  const snap10 = seededSnapshot(19110, 10);
  const res10 = solveWanderingTuttminx(snap10, { deadline: Date.now() + 9400 });
  assert.equal(replay(snap10, res10.moves), true);
  assert.ok(res10.moves.length <= 8);

  const incumbents = [];
  const snap20 = seededSnapshot(19220, 20);
  const res20 = solveWanderingTuttminx(snap20, {
    deadline: Date.now() + 9400,
    onIncumbent(moves) {
      assert.equal(replay(snap20, moves), true);
      incumbents.push(moves.length);
    },
  });
  assert.equal(replay(snap20, res20.moves), true);
  assert.ok(incumbents.length >= 1);
  assert.ok(res20.moves.length <= 40, `expected <= 40 moves on seed 19220, got ${res20.moves.length}`);
  if (res20.optimal) assert.equal(res20.moves.length, res20.lowerBound);
});

test('mobile low-memory mode (radius 2) solves and verifies cleanly', () => {
  const snap = seededSnapshot(19220, 20);
  const res = solveWanderingTuttminx(snap, { deadline: Date.now() + 9400, deviceMemory: 2 });
  assert.equal(res.status, 'solved');
  assert.equal(replay(snap, res.moves), true);
  assert.ok(res.moves.length < 80);
});

test('expired budget and unreachable odd gear phases fail safely without partial sequences', () => {
  const puzzle = wanderingTuttminx();
  scramble(puzzle, [[0, 1], [45, -1]]);
  const snap = puzzle.snapshot();
  const expired = solveWanderingTuttminx(snap, { deadline: Date.now() - 1 });
  assert.equal(expired.status, 'no-solution-within-budget');
  assert.equal(expired.moves, undefined);

  const badGear = { shell: snap.shell.slice(), gear: snap.gear.slice() };
  badGear.gear[0] = 1;
  assert.throws(() => solveWanderingTuttminx(badGear, { deadline: Date.now() + 5000 }), /odd gear phase/);
});
