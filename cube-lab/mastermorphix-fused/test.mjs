import assert from 'node:assert/strict';
import {algebra,axes,depth,home,legal,moves,moving,pieces,pointers,solved,turn,valid,worldVector} from './model.mjs';
import {solve} from './solver.mjs';
import {dot,rotate,sub} from '../hexashift/solid.mjs';
const origin=home(),anchor=pieces.findIndex(p=>p.anchor);
assert.equal(pieces.length,20);
assert.equal(moves.length,12);
assert.equal(pieces.filter(p=>p.anchor).length,1);
assert(pieces[anchor].faces.filter(f=>f.color!==null).length===3);
const near=(a,b)=>Math.hypot(...sub(a,b))<1e-7;
function replay(state,id){
 const m=moves[id],next=turn(state,id),n=worldVector(state,m.n),flags=moving(state,id);
 assert(next&&valid(next));
 for(const [i,p] of pieces.entries()){
  const world=p.vertices.map(v=>worldVector(state,v,state[i])),values=world.map(v=>dot(v,n));
  assert(!(Math.min(...values)<-depth-1e-8&&Math.max(...values)>-depth+1e-8));
  const affected=(dot(worldVector(state,p.center,state[i]),n)>-depth)===m.follows;
  assert.equal(affected,flags[i]);
  for(const [j,v] of world.entries())assert(near(affected?rotate(v,n,m.angle):v,worldVector(next,p.vertices[j],next[i])));
 }
 assert.equal(axes.filter(n=>!near(worldVector(state,n),worldVector(next,n))).length,m.follows?2:0);
 assert.equal(next[anchor],0);
 assert.deepEqual(pointers(next),pointers(state).map(p=>algebra.maps[id][p]));
 return next;
}
for(const [id,m] of moves.entries()){
 const s=replay(origin,id);
 assert.deepEqual(replay(s,m.inverse),origin);
 assert.deepEqual([id,id,id].reduce(replay,s),origin);
}
const outer=turn(origin,0),fused=turn(origin,3);
assert.deepEqual(outer.slice(0,-1),fused.slice(0,-1));
assert.notEqual(outer.at(-1),fused.at(-1));
assert.notDeepEqual(moving(origin,0),moving(origin,3));
assert.deepEqual(solve(outer),[1]);
assert.throws(()=>solve([0,1]));
let longest=0,seed=0xbeef4c17;
for(let i=0;i<20;i++){
 let state=origin;
 for(let j=0;j<160;j++){
  seed=Math.imul(seed,1664525)+1013904223>>>0;
  state=replay(state,legal(state)[Math.floor(seed/2**32*moves.length)]);
 }
 const imported=JSON.parse(JSON.stringify(state));
 assert(valid(imported)&&!solved(imported));
 const plan=solve(imported);
 assert(solved(plan.reduce(replay,imported)));
 longest=Math.max(longest,plan.length);
}
console.log('20 solids with one fused corner block, 12 physical quarter-turns, 20 deep 160-turn imports; longest '+longest);
