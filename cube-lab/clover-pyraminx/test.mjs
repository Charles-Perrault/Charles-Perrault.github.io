import assert from 'node:assert/strict';
import { CloverState, solveClover, inverse } from './model.mjs';
import { cloverGeometry } from './geometry.mjs';
import { posePieces } from '../shape-mods/pose.mjs';

const initial = new CloverState(), geometry = cloverGeometry(initial);
assert.equal(geometry.length, 27);
assert.equal(geometry.filter(p => p.faces.some(f => f.color)).length, 22);
assert.equal(geometry.filter(p => !p.faces.length).length, 5);
assert.equal(new Set(geometry.flatMap(p => p.faces.filter(f => f.color).map(f => f.color))).size, 4);
for (const { faces } of geometry) for (const {points, normal} of faces) {
  assert.ok(points.length >= 3);
  assert.ok(points.flat().every(Number.isFinite));
  assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-7);
}
const fresh = () => new CloverState();
const move = {axis:0,layer:2,direction:1};
const clone = state => JSON.parse(JSON.stringify(state.snapshot()));
assert.equal(initial.turn({...move,layer:1}), false);
assert.equal(initial.turn({...move,axis:3}), false);
assert.equal(initial.turn({...move,direction:2}), false);
assert.equal(initial.turn(move), true);
assert.equal(initial.solved, false);
assert.notDeepEqual(posePieces(initial, geometry), posePieces(fresh(), geometry));
assert.equal(initial.turn(inverse(move)), true);
assert.equal(initial.solved, true);
for (let seed=1;seed<=12;seed++) {
  let rng=seed;
  const rand=n=>Math.floor((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296*n);
  const state=fresh();
  for(let i=0;i<25;i++) {
    const turn={axis:rand(3),layer:rand(3)>0?2:0,direction:rand(3)>0?1:-1};
    assert.equal(state.turn(turn),true);
  }
  const snapshot=clone(state), solution=await solveClover(snapshot);
  assert.ok(solution.length);
  assert.deepEqual(snapshot,clone(state));
  for(const turn of solution) assert.equal(state.turn(turn), true);
  assert.equal(state.solved,true,'seed '+seed);
}
assert.deepEqual(await solveClover(clone(fresh())), []);
const movedCenter=clone(fresh());
movedCenter.pieces[initial.centerIds[0]].position=[-2,0,0];
await assert.rejects(()=>solveClover(movedCenter), /center/i);
console.log('Clover Pyraminx: geometry, legal turns, and 12 imported-state solves verified.');
