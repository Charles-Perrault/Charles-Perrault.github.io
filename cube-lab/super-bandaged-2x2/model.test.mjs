import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeId,bridgeNext,home,markers,moves,moving,permutation,pieces,scramble,solved,turn,validState} from './model.mjs';
import {bridgeGraph,solve} from './solver.mjs';
test('archive six directional badges and internally carried bridge',()=>{
 assert.equal(pieces.length,27);
 assert.equal(pieces.filter(x=>x.kind==='badge').length,6);
 const state=home(), after=turn(state,3);
 assert.equal(state[bridgeId],0);
 assert.equal(after[bridgeId],18);
 assert.equal(turn(after,6),null);
 assert.equal(bridgeNext(18,6),null);
 assert.ok(turn(after,0));
 assert.deepEqual(turn(after,5),state);
 assert.equal(bridgeGraph().size,18);
});
test('legal lattice replays, labeled badges, and bridge goal survive deep history-free import',()=>{
 let seed=9,max=0;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const reached=new Set();
 for(const depth of [51,100,201,401])for(let trial=0;trial<8;trial++){
  let state=home();
  for(const id of scramble(state,depth,random)){
   const last=state;state=turn(state,id);
   assert.ok(validState(state));
   assert.deepEqual(turn(state,moves[id].inverse),last);
   const p=permutation(id);
   assert.deepEqual(markers(last).map(x=>p[x]),markers(state));
   reached.add(state[bridgeId]);
  }
  const input=JSON.parse(JSON.stringify(state)),plan=solve(input);
  max=Math.max(max,plan.length);
  const end=plan.reduce((s,id)=>{assert.ok(moving(s,id));return turn(s,id);},input);
  assert.ok(solved(end));assert.deepEqual(end.slice(0,14),home().slice(0,14));
 }
 assert.equal(reached.size,18);
 assert.ok(max<350);console.log('Maximum length, 32 deep imports:',max);
});
