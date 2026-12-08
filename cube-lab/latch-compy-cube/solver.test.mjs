import test from 'node:test';
import assert from 'node:assert/strict';
import { LatchCompyCube, corners, moves, homeTypes } from './model.mjs';
import { abstractStateTable, rootKey, invertPathFrom } from './kernel.mjs';
import { loopEffect } from './residual.mjs';
import { edgeMacros, tipMacros } from './macros.mjs';
import { solveLatchCompy } from './solver.mjs';

function lcg(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);}
function directReplay(work,word){
  for(const id of word)assert.equal(work.turn(moves[id]),true);
  return work;
}

test('54 rounded facelets include 12 original arrows and correct solved legal directions',()=>{
  const p=new LatchCompyCube();
  assert.equal(p.faces.length,54);
  assert.equal(p.faces.filter(f=>f.latch).length,12);
  assert.equal(p.faces.filter(f=>f.latch?.direction===1).length,6);
  assert.deepEqual(corners.map((_,c)=>p.moveMask(c)),[2,2,1,1,2,2,1,1]);
  assert.deepEqual(homeTypes.reduce((a,v)=>(a[v]++,a),[0,0,0,0]),[3,3,3,3]);
});
test('mixed latches block and one-way turns invert through two legal turns',()=>{
  const p=new LatchCompyCube(), home=p.snapshot();
  const move={corner:2,direction:-1};
  assert.equal(p.turn({...move,direction:1}),false);
  assert.deepEqual(p.snapshot(),home);
  assert.equal(p.turn(move),true);
  assert.equal(p.turn({...move,count:2}),true);
  assert.deepEqual(p.snapshot(),home);
  const all=new Set();
  for(const m of p.scramble(lcg(229),600)){
    assert.equal(p.turn(m),true);
    for(const [c] of corners.entries())all.add(p.moveMask(c));
  }
  assert.deepEqual([...all].sort(),[0,1,2,3]);
});
test('projection table and independently replayable residual basis',()=>{
  const a=abstractStateTable();
  assert.equal(a.keys.length,369568);
  for(const word of [...edgeMacros,...tipMacros]){
    const p=directReplay(new LatchCompyCube(),word);
    assert.deepEqual(p.edges.permutation.map(i=>homeTypes[i]),homeTypes);
    assert.equal(directReplay(p,invertPathFrom(rootKey,word)).solved,true);
  }
  for(const word of tipMacros)assert.equal(loopEffect(word)[0],0);
});
test('120 fresh short, medium, and long scrambles solve without imported history',()=>{
  const lengths=[1,3,8,24,48,96,200,400];
  let turns=0, max=0;
  for(let seed=1;seed<=120;seed++){
    const p=new LatchCompyCube();
    for(const move of p.scramble(lcg(seed),lengths[seed%lengths.length])) assert.equal(p.turn(move),true);
    const state=JSON.parse(JSON.stringify(p.snapshot()));
    const solution=solveLatchCompy(state);
    turns+=solution.length;max=Math.max(max,solution.length);
    const imported=new LatchCompyCube(state.permutation,state.twists);
    for(const move of solution)assert.equal(imported.turn(move),true,`blocked replay, seed ${seed}`);
    assert.equal(imported.solved,true,`not solved, seed ${seed}`);
  }
  assert.ok(turns/120<200);
  assert.ok(max<300);
});
