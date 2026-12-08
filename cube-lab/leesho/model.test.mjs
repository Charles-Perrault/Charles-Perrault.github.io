import test from 'node:test';
import assert from 'node:assert/strict';
import {green,home,moves,scramble,slots,solved,tracks,turn,validState} from './model.mjs';
import {buildTable,solve} from './solver.mjs';
test('two perpendicular cyclic permutations with two common antipodes',()=>{
 assert.equal(slots.length,16);
 assert.deepEqual(tracks.map(t=>t.length),[10,8]);
 assert.deepEqual(tracks[0].filter(i=>tracks[1].includes(i)),[0,4]);
 assert.deepEqual(slots[0].map((v,i)=>Math.round(v*10)),slots[4].map(v=>Math.round(-v*10)).map(v=>v||0));
 for(let id=0;id<4;id++)assert.equal(turn(turn(home(),id),moves[id].inverse),home());
});
test('prove 70 reachable color configurations and their shortest replay',()=>{
 const {length,count,diameter}=buildTable();
 assert.equal(count,70);assert.equal(diameter,7);
 for(let state=0;state<length.length;state++)if(length[state]<255){
  assert.ok(validState(state));
  for(const t of tracks)for(let i=0;i<t.length/2;i++)assert.equal(green(state,t[i]),green(state,t[i+t.length/2]));
  const p=solve(state);
  assert.equal(p.length,length[state]);assert.ok(solved(p.reduce(turn,state)));
 }
 const bad=home()^(1<<0)^(1<<8);
 assert.ok(validState(bad));assert.throws(()=>solve(bad),/cannot be made/);
});
test('fresh deep seeded imports',()=>{
 let seed=52981;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const length of [50,80,200,400])for(let i=0;i<8;i++){
  const state=JSON.parse(JSON.stringify(scramble(home(),length,random).reduce(turn,home())));
  assert.ok(solved(solve(state).reduce(turn,state)));
 }
});
