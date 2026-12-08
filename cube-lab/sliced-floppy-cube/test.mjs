import assert from 'node:assert/strict';
import {pieces,moves,home,options,turn,solved} from './model.mjs';
import {compile,solve} from './solver.mjs';
assert.equal(pieces.length,16);
assert.equal(moves.length,10);
assert.deepEqual(moves.map((_,m)=>options(home()).includes(m)),Array(10).fill(true));
for(const move of moves.keys())assert.ok(solved(turn(turn(home(),move),move)));
const {moving,poseVector,singleTurn}=await import('./model.mjs');
const {rotate}=await import('../hexashift/solid.mjs');
assert.deepEqual(moves.map((_,i)=>moving(home(),i).reduce((a,b)=>a+b)),[8,8,8,8,5,6,5,5,6,5]);
const c=compile();
assert.equal(c.rigid.length,128);
assert.equal(c.groupOrder,15482880n);
for(const {part,q} of c.rigid)for(const [m,{n,angle}] of moves.entries()){
 const next=singleTurn(part,q,m);
 for(const v of pieces[part].vertices){
  const a=poseVector(v,next),before=poseVector(v,q),b=next===q?before:rotate(before,n,angle);
  assert.ok(a.every((x,i)=>Math.abs(x-b[i])<1e-8));
 }
}
let longest=0;
for(let seed=1;seed<=28;seed++){
 let t=seed,s=home();
 for(let i=0;i<200;i++){
  t=(Math.imul(t,1664525)+1013904223)>>>0;
  s=turn(s,Math.floor(t/4294967296*10));assert.ok(s);
 }
 const answer=solve(JSON.parse(JSON.stringify(s)));
 for(const m of answer){s=turn(s,m);assert.ok(s);}
 assert.ok(solved(s));
 longest=Math.max(longest,answer.length);
}
console.log('Sliced Floppy Cube: all oriented maps certified; 28 imported 200-turn states legally replayed, longest '+longest+'.');
