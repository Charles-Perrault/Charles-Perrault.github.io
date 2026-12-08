import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moving,moves,pieces,position,scramble,solved,turn,validState} from './model.mjs';
import {buildTable,solve} from './solver.mjs';
test('four opposed half cuts reverse four wedges each, without axial rotation',()=>{
 const start=home(), flags=new Set();
 assert.equal(pieces.length,8);assert.equal(moves.length,8);
 for(const [i,move] of moves.entries()){
  const mask=moving(start,i), changed=turn(start,i);
  flags.add(mask.join(','));
  assert.equal(mask.filter(Boolean).length,4);
  assert.equal(changed.filter(id=>id>=8).length,4);
  assert.ok(moving(changed,i).every((selected,j)=>selected===mask[j]));
  assert.ok(mask.every((selected,j)=>selected!==moving(start,i^1)[j]));
  assert.deepEqual(turn(changed,move.inverse),start);
 }
 assert.equal(flags.size,8);
});
test('exact labeled graph has 20,160 states and diameter nine, with legal replay everywhere',()=>{
 const table=buildTable();
 assert.equal(table.size,20160);
 let diameter=0;
 for(const code of table.keys()){
  const state=Array.from(code,x=>x.charCodeAt(0));
  assert.ok(validState(state));
  assert.equal(new Set(state.map((pose,i)=>position(i,pose))).size,8);
  const path=solve(state);
  diameter=Math.max(diameter,path.length);
  assert.ok(solved(path.reduce(turn,state)));
 }
 assert.equal(diameter,9);
});
test('deep imported poses solve without a history and impossible states are rejected',()=>{
 let seed=123;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const n of [20,45,60,100,140,180,220,250]){
  const state=scramble(home(),n,random).reduce(turn,home());
  assert.ok(solved(solve(JSON.parse(JSON.stringify(state))).reduce(turn,state)));
 }
 assert.throws(()=>solve(home().map((v,i)=>i===0?9:v)),/unreachable/i);
});
