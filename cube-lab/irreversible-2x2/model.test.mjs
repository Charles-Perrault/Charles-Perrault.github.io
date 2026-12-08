import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moves,moving,permutation,pieces,pointers,scramble,solved,turn,validState} from './model.mjs';
import {solve} from './solver.mjs';
test('irreversible detents and shared axis latch',()=>{
 assert.equal(pieces.length,8);assert.equal(moves.length,6);
 const state=home();
 for(let face=0;face<6;face++){
  const next=turn(state,face), m=permutation(face);
  assert.deepEqual(pointers(next),pointers(state).map(v=>m[v]));
  assert.equal(next.poses.filter(Boolean).length,4);
  assert.equal(moving(next,face),null);
  assert.equal(moving(next,face^1),null);
  assert.equal(moves.filter((_,id)=>moving(next,id)).length,4);
  const path=solve(next);
  assert.ok(path.length>0);
  assert.ok(solved(path.reduce(turn,next)));
 }
});
test('deep legal imported solves without scramble history',()=>{
 let seed=535449;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const depth of [20,60,100,200,400])for(let trial=0;trial<4;trial++){
  const imported=JSON.parse(JSON.stringify(scramble(home(),depth,random).reduce(turn,home())));
  assert.ok(validState(imported));
  const plan=solve(imported);
  assert.ok(solved(plan.reduce((state,id)=>{assert.ok(moving(state,id));return turn(state,id);},imported)));
  console.log(`length ${depth}: ${plan.length} turns`);
 }
 assert.throws(()=>solve({poses:home().poses}),/latched axis/);
});
