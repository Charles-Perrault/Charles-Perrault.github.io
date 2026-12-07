import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Barrel } from './model.mjs';
import { solveBarrel } from './solver.mjs';

const rng = seed => () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 0x100000000);
const mesh = model => model.surfaces.map(piece => piece.map(surface =>
  [surface.color, surface.vertices.map(point => point.map(v => Math.round(v * 1e8)).join(',')).sort().join(';')].join('|')
).sort());
const home = mesh(new Barrel());
function replay(model, moves) {
  for (const move of moves) assert.equal(model.turn(move), true, JSON.stringify(move));
}
async function solveAndCheck(model) {
  // Simulate the worker boundary: only piece placement and center directions.
  const snapshot = structuredClone(model.snapshot());
  const original = structuredClone(snapshot);
  const updates = [];
  const solution = await solveBarrel(snapshot, (fraction, label) => updates.push({fraction, label}));
  assert.deepEqual(snapshot, original);
  assert.ok(solution.length > 0);
  assert.equal(updates.at(-1).fraction, 1);
  replay(model, solution);
  assert.equal(model.solved, true);
  assert.deepEqual(mesh(model), home);
  return solution.length;
}

test('Barrel solver restores full shape and orientation from state-only scrambles', async () => {
  const lengths = [20, 40, 80, 150];
  let maxMoves = 0;
  for (let n = 1; n <= 48; n++) {
    const model = new Barrel();
    replay(model, model.scramble(rng(n), lengths[n % lengths.length]));
    assert.equal(model.solved, false);
    maxMoves = Math.max(maxMoves, await solveAndCheck(model));
  }
  console.log(`48 seeded Barrel scrambles replayed to the exact mesh; longest solution: ${maxMoves} quarter turns.`);
});

test('Barrel solver handles center-only rolls and arbitrary whole-cube frames', async () => {
  const rolled = new Barrel();
  const [R, U, Rn] = [{axis:0,layer:2,direction:-1}, {axis:1,layer:2,direction:-1}, {axis:0,layer:2,direction:1}];
  replay(rolled, Array.from({length: 5}, () => [R,U,Rn,U]).flat());
  assert.equal(JSON.stringify(rolled.pieces), rolled.initial);
  assert.equal(rolled.solved, false);
  await solveAndCheck(rolled);
  const rotated = new Barrel();
  for (const axis of [1, 0, 2]) replay(rotated, [0,1,2].map(layer => ({axis,layer,direction:1})));
  await solveAndCheck(rotated);
});

test('Barrel solver needs no moves on solved state and rejects impossible center placement', async () => {
  assert.deepEqual(await solveBarrel(new Barrel().snapshot()), []);
  const invalid = structuredClone(new Barrel().snapshot());
  invalid.centerDirections[0] = 0;
  await assert.rejects(solveBarrel(invalid), /Invalid Barrel Cube center/);
  const unreachableRoll = structuredClone(new Barrel().snapshot());
  unreachableRoll.centerDirections[0] = 4;
  await assert.rejects(solveBarrel(unreachableRoll), /center orientation is unreachable/);
});
