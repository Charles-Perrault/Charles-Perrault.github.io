import assert from 'node:assert/strict';
import { Cube, scrambleMoves } from './cube.mjs';
import { solveCubeCombinedCenters } from './ccm-solver.mjs';
import { createCenterScheduler } from './ccm-scheduler.mjs';
import { solveCubeWeighted, traceCubeWeightedPlan } from './full-solver.mjs';
import { PackedTurns, unpackTurns } from './packed-turns.mjs';
import { compactWeightedPlan } from './weighted-turns.mjs';

const rng = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const count = moves => {
  let total = 0;
  for (const move of moves) total += (move.endLayer ?? move.layer) - move.layer + 1;
  return total;
};

function checkExactCenterPermutation(cube) {
  const { size } = cube, area = size * size;
  for (let byte = 0; 2 ** (8 * byte) < area * 6; byte++) {
    const serial = new Cube(size, Array.from({ length: 6 }, (_, face) =>
      Uint8Array.from({ length: area }, (_, i) => ((face * area + i) >>> (byte * 8)) & 255)));
    const rescheduled = serial.clone();
    const scheduler = createCenterScheduler(size, m => rescheduled.apply(m));
    traceCubeWeightedPlan(cube, () => {}, op => {
      for (const move of op.word) serial.apply(move);
      scheduler.push(op);
    }, () => {});
    scheduler.finish();
    assert.deepEqual(rescheduled.faces, serial.faces, 'Center schedule changed physical sticker permutation');
    assert.deepEqual(rescheduled.orientations, serial.orientations);
  }
}

assert.throws(() => solveCubeCombinedCenters(new Cube(3)), /four layers/);
assert.equal(solveCubeCombinedCenters(new Cube(4)).length, 0);
const cases = [[4,1501], [5,1502], [9,1503], [21,1504], [64,1505]];
if (process.argv.includes('--large')) cases.push([249,251702], [250,251401,5000]);
for (const [size,seed,scrambleLength] of cases) {
  const cube = new Cube(size);
  for (const move of scrambleMoves(size, rng(seed), scrambleLength)) cube.apply(move);
  const source = new Cube(size, cube.faces.map(face => face.slice()), cube.orientations.slice());
  const expected = source.clone();
  const phases = new Map();
  const started = performance.now();
  const packed = solveCubeCombinedCenters(source, (phase, fraction) => {
    assert(fraction >= 0 && fraction <= 1);
    if (phase === 'ccm-replay') assert(fraction >= (phases.get(phase) ?? 0));
    phases.set(phase, fraction);
  });
  const ccmMs = Math.round(performance.now() - started);
  assert.equal(phases.get('ccm-replay'), 1);
  assert(phases.has('edges') && phases.has('finish'));
  assert(packed.view() instanceof Uint32Array);
  assert.deepEqual(source.faces, expected.faces);
  assert.deepEqual(source.orientations, expected.orientations);
  for (const move of unpackTurns(packed.view())) expected.apply(move);
  assert(expected.isSolved());
  assert.equal(new Set(expected.faces.map(face => face[0])).size, 6);
  const reference = compactWeightedPlan(solveCubeWeighted(cube), size, new PackedTurns());
  const weighted = count(reference), ccm = count(packed);
  assert(ccm <= weighted);
  if (size >= 64) assert(ccm < weighted);
  if (seed === 251401) assert.deepEqual([weighted, ccm], [930965, 728333], 'Frozen CCM benchmark changed');
  if (size === 21 || size === 250) checkExactCenterPermutation(cube);
  console.log(JSON.stringify({ size, seed, weighted, ccm, ccmMs }));
}
