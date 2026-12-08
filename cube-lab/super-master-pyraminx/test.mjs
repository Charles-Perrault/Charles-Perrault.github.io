import assert from 'node:assert/strict';
import {algebra,candidates,canTurn,fixedBlockers,home,legal,moves,moving,pieces,poseVector,pointers,signatures,solved,turn,valid} from './model.mjs';
import {solve} from './solver.mjs';
import {dot,rotate,sub} from '../hexashift/solid.mjs';
const origin=home();
assert.equal(pieces.length,52);
assert.equal(pieces.filter(p=>p.faces.some(f=>f.color!==null)).length,36);
assert.equal(fixedBlockers.length,32);
assert.equal(moves.length,28);
assert.equal(legal(origin).length,20); // all four negative caps are initially empty
const byShape=s=>s.map((pose,i)=>signatures[i][pose]).sort().join('/');
function blockBy(p,m){
 const positions=p.vertices.map(v=>dot(v,m.n)),lo=Math.min(...positions),hi=Math.max(...positions);
 return [m.lo,m.hi].some(d=>lo<d-1e-8&&hi>d+1e-8);
}
for(const m of candidates){
 assert.equal(fixedBlockers.some(p=>blockBy(p,m)),m.type==='diagonal'&&m.layer>0&&m.layer<5);
}
function replay(state,id){
 const m=moves[id],flags=moving(state,id),next=turn(state,id);
 assert(canTurn(state,id)&&next);
 assert(!fixedBlockers.some(p=>blockBy(p,m)));
 for(const [i,p] of pieces.entries()){
  const center=poseVector(p.center,state[i]),where=dot(center,m.n),
   active=m.lo<where&&where<m.hi;
  assert.equal(flags[i],active);
  for(const v of [p.center,p.vertices[0]]){
   const q=poseVector(v,state[i]),expected=active?rotate(q,m.n,m.angle):q;
   assert(Math.hypot(...sub(expected,poseVector(v,next[i])))<1e-7);
  }
 }
 assert.deepEqual(pointers(next),pointers(state).map(p=>algebra.maps[id][p]));
 return next;
}
for(const [id,m] of moves.entries()){
 if(!canTurn(origin,id)){assert.equal(turn(origin,id),null);continue;}
 const a=replay(origin,id);
 assert.deepEqual(replay(a,m.inverse),origin);
 let s=a;
 const order=m.type==='cart'?4:3;
 for(let j=1;j<order;j++)s=replay(s,id);
 assert.deepEqual(s,origin);
}
const cart=moves.findIndex(m=>m.label==='X+'),reshaped=replay(origin,cart);
assert.notEqual(byShape(origin),byShape(reshaped));
assert(legal(reshaped).some(id=>!canTurn(origin,id)),'A blank cap should enable after reshaping');
assert.deepEqual(solve(reshaped),[cart^1]);
assert.throws(()=>solve([0,1]));
let longest=0,seed=0x737de2;
for(let i=0;i<20;i++){
 let state=origin;
 for(let j=0;j<180;j++){
  seed=Math.imul(seed,1664525)+1013904223>>>0;
  const options=legal(state);
  state=replay(state,options[Math.floor(seed/2**32*options.length)]);
 }
 const imported=JSON.parse(JSON.stringify(state));
 assert(valid(imported)&&!solved(imported));
 const plan=solve(imported);
 assert(solved(plan.reduce(replay,imported)));
 longest=Math.max(longest,plan.length);
}
console.log('52 solids, 32 invariant blockers, 14 potential slices, 20 deep 180-turn imports replayed; longest '+longest);
