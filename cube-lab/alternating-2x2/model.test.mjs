import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moves,moving,normalize,scramble,solved,turn,validState} from './model.mjs';
import {buildTable,key,solve} from './solver.mjs';
test('direction alternates, including direct same-face undo',()=>{
 for(let id=0;id<moves.length;id+=2){
  const state=turn(home(),id);
  assert.equal(state.sense,-1);assert.equal(state.poses.filter(Boolean).length,4);
  assert.equal(moving(state,id),null);
  assert.ok(moving(state,moves[id].inverse));
  assert.deepEqual(turn(state,moves[id].inverse),home());
 }
});
test('certify complete normalized table and shortest depth at every state',()=>{
 const {back,diameter}=buildTable();
 assert.equal(back.size,30618);assert.equal(diameter,18);
 for(const [code,{depth}] of back){
  const vals=Array.from(code,c=>c.charCodeAt(0)),sense=vals.pop()-1;
  const state={poses:vals,sense};
  assert.ok(validState(state));
  const path=solve(state);assert.equal(path.length,depth);
  assert.ok(solved(path.reduce(turn,state)));
 }
 assert.throws(()=>solve({...home(),sense:-1}),/cannot arise/);
});
test('fresh deep imports replay exactly with no move history',()=>{
 let seed=890412;
 const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const length of [20,81,100,201,400])for(let i=0;i<6;i++){
  const state=JSON.parse(JSON.stringify(scramble(home(),length,rng).reduce(turn,home())));
  const plan=solve(state);
  assert.ok(solved(plan.reduce((s,id)=>{assert.ok(moving(s,id));return turn(s,id);},state)));
  assert.equal(plan.length,buildTable().back.get(key(normalize(state))).depth);
 }
});
