import assert from 'node:assert/strict';
import {solve} from './solver.mjs';
import {algebra,home,moves,moving,pieces,poseVector,pointers,solved,turn,valid} from './model.mjs';
import {dot,rotate,sub} from '../hexashift/solid.mjs';
const origin=home();
assert.equal(pieces.length,28);
assert.deepEqual(algebra.kinds.map(x=>new Set(x).size),[12,4,6,6]);
assert.equal(moves.length,20);
for(const [i,m] of moves.entries()){
 const cardinal=m.kind==='cartesian';
 assert.equal(m.d,cardinal ? .81 : .333526099730881);
 assert.equal(moving(origin,i).filter(Boolean).length,cardinal?3:10);
 const times=cardinal?2:3;
 let s=origin;
 for(let j=0;j<times;j++)s=turn(s,i);
 assert.deepEqual(s,origin);
 assert.deepEqual( turn(turn(origin,i),m.inverse),origin);
}
const same=(a,b)=>Math.hypot(...sub(a,b))<1e-7;
function apply(s,id){
 const m=moves[id],next=turn(s,id),flags=moving(s,id);
 assert(next&&valid(next));
 for(const [i,p] of pieces.entries()){
  const cur=dot(poseVector(p.center,s[i]),m.n)*m.end;
  const affected=cur>m.d;
  assert.equal(flags[i],affected);
  for(const point of [p.vertices[0],p.vertices.at(-1),p.center]){
   const before=poseVector(point,s[i]),expect=affected?rotate(before,m.n,m.angle):before;
   assert(same(expect,poseVector(point,next[i])));
  }
 }
 assert.deepEqual(pointers(next),pointers(s).map(p=>algebra.maps[id][p]));
 return next;
}
assert(solved(solve(apply(origin,16)).reduce(apply,apply(origin,16))));
assert.throws(()=>solve([]));
let longest=0,seed=0x4f90ba71;
for(let trial=0;trial<20;trial++){
 let state=origin;
 for(let j=0;j<150;j++){
  seed=Math.imul(seed,1664525)+1013904223>>>0;
  state=apply(state,Math.floor(seed/2**32*moves.length));
 }
 const imported=JSON.parse(JSON.stringify(state));
 assert(valid(imported)&&!solved(imported));
 const plan=solve(imported);
 assert(solved(plan.reduce(apply,imported)));
 longest=Math.max(longest,plan.length);
}
console.log('28 spherical pieces, 10 cut ends, 20 independently replayed imported 150-turn states; longest '+longest);
