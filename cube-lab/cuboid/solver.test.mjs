import assert from 'node:assert/strict';
import { Cuboid, ShapeCuboid } from './model.mjs';
import { solveCuboid } from './solver.mjs';

const random = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);

for (const dimensions of [[1, 2, 3], [2, 3, 4], [2, 3, 3], [3, 3, 3], [4, 5, 6]]) {
  for (let seed = 1; seed <= 3; seed++) {
    const model = new Cuboid(dimensions, true);
    for (const move of model.scramble(random(seed), 70)) assert(model.turn(move));
    const result = solveCuboid(model);
    assert.equal(result.status, 'solved', dimensions.join('×'));
    for (const move of result.moves) assert(model.turn(move));
    assert(model.solved);
  }
}

for (let seed = 1; seed <= 4; seed++) {
  const model = new ShapeCuboid([1, 3, 3]);
  for (const move of model.scramble(random(seed), 35)) assert(model.turn(move));
  const result = solveCuboid(model);
  assert.equal(result.status, 'solved', JSON.stringify(result));
  for (const move of result.moves) assert(model.turn(move));
  assert(model.solved);
}

const model = new ShapeCuboid([1, 3, 3]);
const dimensions = model.dimensions;
assert.deepEqual(solveCuboid(model), { status: 'solved', moves: [] });
for (const move of model.scramble(random(23), 35)) assert(model.turn(move));
assert.equal(solveCuboid(model, { milliseconds: 0 }).status, 'limit');
assert.deepEqual(model.dimensions, dimensions);
console.log('Cuboid snapshot plans replayed to solved in both turn modes.');
