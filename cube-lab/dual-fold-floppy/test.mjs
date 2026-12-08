import assert from 'node:assert/strict';
import {pieces,home,moves,moving,turn,solved} from './model.mjs';
assert.equal(pieces.length,15);
assert.equal(moves.length,6);
for(const [id,m] of moves.entries()) assert.ok(solved(turn(turn(home(),id),m.inverse)));
const {compile,solve}=await import('./solver.mjs');
const {legal,poseVector,shapeKey,single}=await import('./model.mjs');
const {rotate}=await import('../hexashift/solid.mjs');
const c=compile();
assert.equal(c.rigid.length,165);
assert.equal(c.groupOrder,587865600n);
for(const {part,q} of c.rigid)for(const [m,{n,angle}] of moves.entries()){
 const to=single(part,q,m);
 for(const v of pieces[part].vertices){
  const p=poseVector(v,q),r=poseVector(v,to),target=to===q?p:rotate(p,n,angle);
  assert.ok(r.every((x,i)=>Math.abs(x-target[i])<1e-8));
 }
}
let max=0;
for(let seed=1;seed<=24;seed++){
 let t=seed,s=home();
 for(let i=0;i<200;i++){
  assert.equal(legal(s).length,6);
  t=(Math.imul(t,1664525)+1013904223)>>>0;s=turn(s,Math.floor(t/4294967296*6));assert.ok(s);
  assert.equal(shapeKey(s),shapeKey(home()));
 }
 const plan=solve(JSON.parse(JSON.stringify(s)));
 for(const m of plan){s=turn(s,m);assert.ok(s);}
 assert.ok(solved(s));
 max=Math.max(max,plan.length);
}
console.log('Dual Fold Floppy Cube: all 165 rigid addresses verified; 24 imported 200-turn states legally replayed; longest '+max+'.');
