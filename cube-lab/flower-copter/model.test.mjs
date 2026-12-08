import assert from 'node:assert/strict';
import test from 'node:test';
import { solidCount,removedCount } from './geometry.mjs';
import { normals,pieces,J,home,apply,invert,turn,available,capture,reverse,solved,scramble,serialize,deserialize,key,angles,rotate,sideOf } from './model.mjs';
import { identity,rotateExact,exactSide } from './exact.mjs';
import { regularRank,regularSolve,geometryRelabel } from './regular.mjs';
import { solve } from './solver.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
const exported=s=>JSON.parse(JSON.stringify(serialize(s)));
test('archive cuts, missing side sectors, and independent edge and vertex jumbling',()=>{
 assert.equal(solidCount,149);assert.equal(removedCount,24);assert.equal(pieces.length,125);
 assert.equal(normals.length,20);
 const s=home();
 assert.equal(available(s).length,20);
 for(const m of [{axis:0,angle:J},{axis:12,angle:Math.PI/3}]){
   const t=turn(s,m);
   assert(!solved(t));assert(available(t).length<20);assert(solved(turn(t,invert(m))));
   const blocked=normals.findIndex((_,i)=>!capture(t,i));
   assert.throws(()=>turn(t,{axis:blocked,angle:angles(blocked)[0]}),/blocked/);
 }
 const w=scramble(s,102,seed(3029));
 const t=apply(s,w);
 assert.equal(key(deserialize(exported(t))),key(t));
 assert(solved(apply(t,reverse(w))));
});
test('all exact rotations agree with archive angles and exact side checks',()=>{
 for(let axis=0;axis<20;axis++)for(let i=0;i<5;i++){
   const m=rotateExact(identity,axis,i);
   assert(m.pose.every((v,j)=>rotate(identity.pose[j],normals[axis],angles(axis)[i]).every((x,k)=>Math.abs(x-v[k])<1e-10)));
 }
 const s=apply(home(),scramble(home(),30,seed(383)));
 for(let axis=0;axis<20;axis++)for(let i=0;i<pieces.length;i++){
   const signs=pieces[i].vertices.map((_,j)=>exactSide(s[i],i,j,axis));
   assert.equal(sideOf(s[i],i,axis),signs.includes(1)&&signs.includes(-1)?-1:Number(signs.includes(1)));
 }
});
test('constructively solves deep ordinary imports; orientation ranks match proved bounds',()=>{
 assert.deepEqual(regularRank(),[11,15]);
 for(const t of [18,185,1221]){
   const s=apply(home(),scramble(home(),120,seed(t),'ordinary'));
   const plan=regularSolve(deserialize(exported(s)));
   assert(plan?.length);assert(solved(apply(s,plan)));
   console.log('120 conventional turns, seed %d -> %d verified turns',t,plan.length);
 }
});
test('history-free mixed import routes back through rigid cuts',()=>{
 const s=apply(home(),scramble(home(),20,seed(551)));
 const plan=solve(exported(s),()=>{},{exactDepth:0});
 assert(plan?.length);assert(solved(apply(s,plan)));
 console.log('20 mixed turns -> %d verified turns',plan.length);
});

test('congruent relabeling preserves every legal cap and its captured count',()=>{
 const rng=seed(81), regular=apply(home(),scramble(home(),85,rng,'ordinary'));
 const s=apply(regular,scramble(regular,11,rng));
 const virtual=geometryRelabel(s);
 assert.deepEqual(available(virtual),available(s));
 for(let axis=0;axis<normals.length;axis++)assert.equal(capture(s,axis)?.length,capture(virtual,axis)?.length);
});
