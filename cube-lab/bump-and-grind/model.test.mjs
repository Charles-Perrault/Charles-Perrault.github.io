import test from 'node:test';
import assert from 'node:assert/strict';
import {aligned,home,moves,moving,pieces,scramble,shape,solved,turn,validState} from './model.mjs';
import {solve} from './solver.mjs';
test('eight cut prisms, three misalignment directions and exactly invertible detents',()=>{
 assert.equal(pieces.length,8);assert.equal(moves.length,42);
 assert.deepEqual(shape(home()),[2]);
 const neutral=turn(home(),35);
 assert.deepEqual(neutral,aligned());
 assert.deepEqual(shape(neutral),[0,1,2]);
 for(let id=0;id<moves.length;id++){
  const state=turn(neutral,id);
  assert.ok(validState(state));
  assert.deepEqual(shape(state),moves[id].steps%2?[moves[id].axisId]:[0,1,2]);
  assert.deepEqual(turn(state,moves[id].inverse),neutral);
 }
});
test('all four seam layouts and all exact detents in deep random, history-free solves',()=>{
 let seed=67314514,max=0;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const seen=new Set();
 for(const length of [51,100,201,401])for(let i=0;i<8;i++){
  let state=home();
  for(const id of scramble(state,length,random)){
   const previous=state;state=turn(state,id);
   assert.ok(validState(state));assert.deepEqual(turn(state,moves[id].inverse),previous);
   seen.add(shape(state).toString());
  }
  const plan=solve(JSON.parse(JSON.stringify(state)));max=Math.max(max,plan.length);
  assert.ok(solved(plan.reduce((s,id)=>{assert.ok(moving(s,id));return turn(s,id);},state)));
 }
 assert.deepEqual([...seen].sort(),['0','0,1,2','1','2']);
 assert.ok(max<=15);console.log(`Maximum replay length, 32 deep states: ${max}`);
});
