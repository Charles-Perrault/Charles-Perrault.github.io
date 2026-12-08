import assert from 'node:assert/strict';
import {pieces,moves,home,options,turn,solved,moving,poseVector,singleTurn} from './model.mjs';
import {compile,solve} from './solver.mjs';
import {key,rotate} from '../hexashift/solid.mjs';

const shape=s=>pieces.map(({vertices},i)=>vertices.map(v=>key(poseVector(v,s[i]))).sort().join('/')).sort().join('|');
const {index,oriented,count}=compile();
assert.equal(pieces.length,17);
assert.equal(oriented,68);
assert.equal(count,768);
assert.deepEqual(moves.map((_,i)=>moving(home(),i).reduce((a,b)=>a+b)),[6,5,6,6,5,6]);
for(const m of moves.keys()){
  assert.ok(solved(turn(turn(home(),m),m)));
  assert.notEqual(shape(turn(home(),m)),shape(home()));
}
for(const [label] of index){
  let s=Array.from(label,c=>c.charCodeAt(0));
  assert.equal(options(s).length,6);
  const plan=solve(s);
  for(const m of plan){
    const next=turn(s,m);assert.ok(next);
    for(const [i,q] of s.entries())if(q!==next[i])for(const v of pieces[i].vertices){
      const before=poseVector(v,q),after=poseVector(v,next[i]),target=rotate(before,moves[m].n,Math.PI);
      assert.ok(after.every((x,k)=>Math.abs(x-target[k])<1e-8));
    }
    s=next;
  }
  assert.ok(solved(s));
}
let max=0;
for(let seed=1;seed<=32;seed++){
  let t=seed,s=home();
  for(let i=0;i<200;i++){
    t=(Math.imul(t,1664525)+1013904223)>>>0;
    s=turn(s,Math.floor(t/4294967296*6));
  }
  const plan=solve(JSON.parse(JSON.stringify(s)));
  assert.ok(solved(plan.reduce(turn,s)));
  max=Math.max(max,plan.length);
}
console.log('Floppy Case Cube: all 768 reachable states and 32 imported 200-turn scrambles replayed; longest sampled shortest plan '+max+'.');
