import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { spatialPuzzle } from './model.mjs';
const build = async () => {
  const url = new URL('./wandering-tuttminx.mjs', import.meta.url);
  assert.ok(fs.existsSync(url), 'missing Wandering gear model');
  return (await import(url)).wanderingTuttminx();
};

test('32 shell turns and 32 independent centers follow the photo witnesses', async () => {
  const p = await build();
  const f = p.moves.find(x => x.order === 5), h = p.moves.find(x => x.order === 3);
  assert.equal(p.moves.length, 64);
  for (const row of p.neighbors) assert.ok(row.length >= 5 && row.length <= 6);
  p.turn(f, 1);
  assert.equal(p.gearPhases[f.face], 2);
  assert.equal(p.gearPhases[p.neighbors[f.face][0]], 10);
  p.turn(f, -1);
  p.turn(h, 1);
  assert.equal(p.gearPhases[h.face], 4);
  for (const i of p.neighbors[h.face]) {
    assert.equal(p.gearPhases[i], p.gearTeeth[i] === 10 ? 4 : 8);
  }
  p.reset();
  const gear = p.moves.find(x => x.gear && x.face === f.face);
  p.turn(gear, 1);
  assert.deepEqual(p.state, p.home);
  assert.equal(p.isSolved(), false);
  assert.equal(p.gearPhases.filter(Boolean).length, 1);
  p.turn(gear, -1);
  assert.equal(p.isSolved(), true);
});

test('shell sticker permutation matches native Tuttminx and both directions reverse 1000 mixed turns', async () => {
  const p = await build(), native = spatialPuzzle('tuttminx', 2);
  const baseline = p.snapshot(), entries = [];
  let seed = 3842380;
  for (let j = 0; j < 1000; j++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const move = p.moves[(seed >>> 16) % p.moves.length], d = seed >>> 31 ? 1 : -1;
    entries.push([move, d]); p.turn(move, d);
    if (!move.gear) native.turn(native.moves[move.face], d);
    assert.deepEqual(p.state.slice(0, native.state.length), native.state);
  }
  assert.equal(p.isSolved(), false);
  assert.ok(p.gearPhases.some(Boolean));
  for (const [move, d] of entries.reverse()) p.turn(move, -d);
  assert.deepEqual(p.snapshot(), baseline);
});

test('there is a movable three-tooth peg at each physical corner', async () => {
  const p = await build();
  const pegs = p.stickers.filter(t => t.peg);
  assert.equal(pegs.length,60);
  for (const t of pegs) {
    assert.equal(p.gearTeeth[t.face],10);
    assert.equal(t.peg.teeth.length,3);
    assert.ok(p.moves.some(m => !m.gear && p.affected(t,m)));
  }
});
