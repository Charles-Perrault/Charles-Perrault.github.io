import assert from 'node:assert/strict';
import {algebra,home,legal,moving,moves,pieces,poseVector,pointers,solved,turn,valid} from './model.mjs';
import {compile,solve} from './solver.mjs';
import {key,rotate} from '../hexashift/solid.mjs';
assert.equal(pieces.length,81);
assert.equal(pieces.filter(p=>p.visible).length,34);
assert.equal(moves.length,48);
assert.deepEqual(compile().map(x=>x.size),[194880,184680,194880]);
const contour=s=>{
  const p=pieces.flatMap((body,i)=>body.vertices.map(v=>poseVector(v,s[i])));
  return [0,1,2].flatMap(k=>[Math.min(...p.map(v=>v[k])),Math.max(...p.map(v=>v[k]))]);
};
assert.ok(moves.some((_,i)=>contour(turn(home(),i)).some((v,j)=>Math.abs(v-contour(home())[j])>1e-8)));
let longest=0;
for(let seed=1;seed<=14;seed++){
 let s=home(),t=seed;
 for(let i=0;i<160;i++){
  t=(Math.imul(t,1664525)+1013904223)>>>0;
  const options=legal(s),m=options[Math.floor(t/4294967296*options.length)];
  const selected=moving(s,m),next=turn(s,m);
  assert.ok(next&&valid(next));
  assert.deepEqual(pointers(next),pointers(s).map(p=>algebra.maps[m][p]));
  if(i%40===0)for(const {id,vertices} of pieces)for(const p of vertices){
    const before=poseVector(p,s[id]),after=poseVector(p,next[id]),expected=selected[id]?rotate(before,moves[m].n,moves[m].angle):before;
    assert.ok(after.every((v,j)=>Math.abs(v-expected[j])<1e-8));
  }
  s=next;
 }
 const answer=solve(JSON.parse(JSON.stringify(s)));
 for(const m of answer){s=turn(s,m);assert.ok(s);}
 assert.ok(solved(s));
 longest=Math.max(longest,answer.length);
}
console.log('Tetrahedral Pyraminx Crystal: 81 pieces, 3 complete ordered triple tables, 14 imported 160-turn legal solves; longest '+longest+'.');
