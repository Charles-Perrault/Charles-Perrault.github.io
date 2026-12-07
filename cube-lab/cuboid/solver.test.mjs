import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cuboid, ShapeCuboid } from './model.mjs';
import { solveCuboid } from './solver.mjs';
import { completeCuboid } from './complete-solver.mjs';

function random(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 2**32);
}
function apply(cuboid, moves) {
  for (const move of moves) assert.equal(cuboid.turn(move), true, JSON.stringify(move));
}
async function solveAndReplay(Model, dimensions, seed, length) {
  const cuboid = new Model(dimensions, true);
  apply(cuboid, cuboid.scramble(random(seed), length));
  assert.equal(cuboid.solved, false);
  const snapshot = structuredClone(cuboid);
  const old = structuredClone(snapshot);
  const result = await solveCuboid(snapshot, { exactFallback: false });
  assert.equal(result.status, 'solved', result.message);
  assert.deepEqual(snapshot, old);
  apply(cuboid, result.moves);
  assert.equal(cuboid.solved, true);
}
test('half-turn rectangular solver works for every parity mask and large unequal dimensions', async () => {
  const all = [2, 3, 4, 5, 6, 7];
  for (const a of all.slice(0,4)) for (const b of all.filter(x=>x>a)) for (const c of all.filter(x=>x>b)) {
    await solveAndReplay(Cuboid, [a,b,c], 7919*a+71*b+c, 60);
    await solveAndReplay(Cuboid, [c,b,a], 19*a+37*b+c, 75);
  }
  for (const dims of [[12,20,15], [15,12,20], [31,32,33], [50,51,49]]) {
    await solveAndReplay(Cuboid, dims, 1400+dims[0], 6*Math.max(...dims));
  }
});
test('regular cube sizes dispatch to the verified N×N solver', async () => {
  for (const size of [2,3,4,5,7,10,18]) {
    await solveAndReplay(Cuboid, [size,size,size], 201+size, 30);
  }
});
test('rectangles with one square cross-section use the quarter-turn placements', async () => {
  for(const dims of [[2,6,6], [3,5,5], [8,4,8], [6,6,5]]) {
    await solveAndReplay(Cuboid,dims,764,48);
  }
});
test('model tracks all stickers past Uint16 capacity', () => {
  const cuboid=new Cuboid([104,105,106],true);
  const ids=cuboid.identities;
  assert.ok(ids.every(side=>side instanceof Uint32Array));
  const count=ids.reduce((sum,side)=>sum+side.length,0);
  assert.ok(count>65536);
  assert.equal(ids.at(-1).at(-1),count-1);
});
test('shape solver restores movement and real stickers without history', async () => {
  for(const dims of [[1,2,3],[1,3,3],[2,2,3],[2,3,4],[2,2,4]]) {
    await solveAndReplay(ShapeCuboid,dims,1931,12);
  }
});
test('exact search legally handles dynamic levels and repeated quarter moves, no timeout', () => {
  const model=new ShapeCuboid([2,3,4]), progress=[];
  const word=[{axis:0,layer:0,direction:1},{axis:1,layer:0,direction:1},{axis:1,layer:0,direction:1}];
  apply(model,word);
  assert.equal(model.solved,false);
  const result=completeCuboid(model,stage=>progress.push(stage));
  assert.ok(progress.length>1);
  apply(model,result);
  assert.equal(model.solved,true);
});

test('padded-lattice localized commutators solve hard default 3x3x5 shapes', async () => {
  for (const seed of [1, 33, 911, 19827]) {
    const model = new ShapeCuboid([3,3,5]);
    const initial = model.pieces.map(({position})=>position.join()).sort().join(';');
    apply(model, model.scramble(random(seed + 3*7919 + 3*791 + 5)));
    assert.notEqual(model.pieces.map(({position})=>position.join()).sort().join(';'), initial);
    const result = await solveCuboid(structuredClone(model), { exactFallback: false });
    assert.equal(result.status, 'solved', result.message);
    assert.ok(result.moves.length < 1500, 'short localized commutators keep playback practical');
    apply(model, result.moves);
    assert.equal(model.solved, true);
  }
});
