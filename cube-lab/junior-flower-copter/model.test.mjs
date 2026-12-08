import assert from 'node:assert/strict';
import test from 'node:test';
import { normals,planes,adjacent,unit,add,dot,moveDefs,lensSlots,poseSlot } from './geometry.mjs';
import {home,orientations,info,scramble,turn,apply,reverse,solved,capture} from './model.mjs';
import {validate,solve,solveTable} from './solver.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
test('exact archive cap geometry has 24 overlap lenses and no triple overlap',()=>{
 assert.equal(normals.length,20);assert.equal(info.length,45);assert.equal(lensSlots.length,24);
 for(let i=0;i<20;i++)for(let j=i+1;j<20;j++){
   const separation=Math.acos(Math.max(-1,Math.min(1,dot(normals[i],normals[j]))));
   const possible=separation<Math.acos(planes[i].d)+Math.acos(planes[j].d);
   assert.equal(possible,i<12&&j>=12&&adjacent(i,j));
   if(possible){
     const m=unit(add(normals[i],normals[j]));
     assert(dot(m,normals[i])>planes[i].d&&dot(m,normals[j])>planes[j].d);
   }
 }
 for(const i of lensSlots)for(const j of lensSlots)assert.equal(poseSlot.filter(p=>p[i]===j).length,1);
 assert.equal(orientations.length,24);
 assert.equal(solveTable().count,24*23*22);
});
test('edge and vertex turns capture different sizes and replay exact inverses',()=>{
 const s=home();
 for(let a=0;a<20;a++){
   assert.equal(capture(s,a).length,a<12?3:4);
   assert(solved(apply(s,Array.from({length:a<12?2:3},()=>({axis:a,direction:1})))));
 }
 assert.throws(()=>turn(s,{axis:0,direction:-1}),/180° edge or signed 120° vertex/);
 const w=scramble(260,seed(770));assert(solved(apply(apply(s,w),reverse(w))));
});
test('rejects independently rotated edge cap and legally solves state-only layered imports',()=>{
 const p=home();p[1]=turn(home(),{axis:0,direction:1})[1];assert.throws(()=>validate(p),/parity/);
 for(const [n,v] of [[180,19],[212,17],[260,811],[300,400]]){
  const rng=seed(v),prefix=Array.from({length:80},()=>moveDefs[Math.floor(rng()*12)]);
  const s=apply(apply(home(),prefix),scramble(n,rng));
  const sol=solve(JSON.parse(JSON.stringify([...s])));
  assert(sol.length>0);assert(solved(apply(s,sol)));
  console.log('80 edge-prefix + %d mixed rotor turns -> %d legal moves',n,sol.length);
 }
});
