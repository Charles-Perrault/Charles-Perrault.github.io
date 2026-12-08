import test from 'node:test';
import assert from 'node:assert/strict';
import {home,key,moves,moving,pieces,scramble,solved,turn} from './model.mjs';
import {buildTable,solve} from './solver.mjs';
test('each archived side turns only its three pieces and is a true half turn',()=>{
 assert.equal(pieces.length,11);
 assert.equal(moves.length,5);
 const state=home(), boundaries=new Set();
 for(let move=0;move<5;move++){
  const part=moving(state,move);
  assert.equal(part.filter(Boolean).length,3);
  boundaries.add(part.join(','));
  assert.deepEqual(turn(turn(state,move),move),state);
 }
 assert.equal(boundaries.size,5);
});
test('reverse BFS covers the full labeled component and verifies every solution',()=>{
 const table=buildTable();
 assert.equal(table.size,30720);
 let diameter=0;
 for(const code of table.keys()){
  const state=Array.from(code,s=>s.charCodeAt(0)), path=solve(state);
  assert.ok(solved(path.reduce(turn,state)));
  diameter=Math.max(diameter,path.length);
 }
 assert.equal(diameter,15);
});
test('deep state-only serialization has no move history and invalid states are rejected',()=>{
 let seed=810487;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=50;i<=250;i+=7){
   const initial=scramble(home(),i,rand).reduce(turn,home()), state=JSON.parse(JSON.stringify(initial));
   assert.equal(key(state),key(initial));
   assert.ok(solved(solve(state).reduce(turn,state)));
 }
 assert.throws(()=>solve([99]),/invalid/i);
 assert.throws(()=>solve(home().map((v,i)=>i===10?5:v)),/unreachable/i);
});
