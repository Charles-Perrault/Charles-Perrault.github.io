import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moves,moving,pieces,scramble,solved,turn} from './model.mjs';
import {buildTable,solve} from './solver.mjs';
test('paired circle patches stay fixed for a body spin; side flips move them',()=>{
 const start=home();
 assert.equal(pieces.length,14);
 assert.equal(moves.length,8);
 const spun=turn(start,6);
 assert.ok(spun.slice(0,7).every(pose=>pose===1));
 assert.ok(spun.slice(7).every(pose=>pose===0));
 const flipped=turn(start,0);
 assert.ok(flipped.slice(7).some(pose=>pose>=3));
 for(const [i,move] of moves.entries())assert.deepEqual(turn(turn(spun,i),move.inverse),spun);
 for(let i=0;i<6;i+=2)assert.ok(moving(start,i).every((v,j)=>v!==moving(start,i+1)[j]));
});
test('all 82,944 reachable states replay to exact solved in at most ten moves',()=>{
 const table=buildTable();
 assert.equal(table.size,82944);
 let diameter=0;
 for(const code of table.keys()){
  const state=Array.from(code,ch=>ch.charCodeAt(0)),path=solve(state);
  assert.ok(solved(path.reduce(turn,state)));
  diameter=Math.max(diameter,path.length);
 }
 assert.equal(diameter,10);
});
test('fresh deep JSON snapshots solve without history; inconsistent cap poses are rejected',()=>{
 let seed=452;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const n of [30,60,125,180,200,250]){
  const state=scramble(home(),n,random).reduce(turn,home());
  assert.ok(solved(solve(JSON.parse(JSON.stringify(state))).reduce(turn,state)));
 }
 assert.throws(()=>solve(home().map((p,i)=>i===12?1:p)),/unreachable/i);
});
