import assert from 'node:assert/strict';
import test from 'node:test';
import { ShapeModState, solveShapeMod, variants } from './state.mjs';
import { shapePieces } from './geometry.mjs';
import { posePieces } from './pose.mjs';
import { ghostRest } from './ghost.mjs';
const turn=(axis,layer,direction)=>({axis,layer,direction});
const seeded=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
function play(model,moves) { for(const m of moves) assert.ok(model.turn(m),JSON.stringify(m)); }
test('Ghost starts parked, blocks cross-axis motion, and accepts it after alignment',()=>{
 const model=new ShapeModState('ghost');
 assert.ok(model.solved);
 assert.ok(!model.turn(turn(1,0,1)));
 play(model,model.align());
 assert.ok(!model.solved);
 assert.ok(model.turn(turn(1,0,1)));
 assert.ok(model.turn(turn(1,0,-1)));
 play(model,model.align(ghostRest));
 assert.ok(model.solved);
});
for(const variant of Object.keys(variants)) test(variant+' restores shape and full cubie geometry without history',async()=>{
 const geometry=shapePieces(variants[variant]);
 const start=new ShapeModState(variant);
 const baseline=posePieces(start,geometry,start.parking());
 for(let seed=1;seed<=12;seed++){
  const model=new ShapeModState(variant);
  play(model,model.align());
  play(model,model.scramble(seeded(seed),20+seed*3));
  if(variant==='ghost'&&seed%2)play(model,model.align(ghostRest));
  assert.equal(model.solved,false);
  const snapshot=structuredClone(model.snapshot()), original=structuredClone(snapshot);
  const moves=await solveShapeMod(snapshot);
  assert.deepEqual(snapshot,original);
  assert.ok(moves.length);
  play(model,moves);
  assert.ok(model.solved);
  assert.deepEqual(posePieces(model,geometry,model.parking()),baseline);
 }
});
