import assert from 'node:assert/strict';
import test from 'node:test';
import { solidCount,removedCount,carrierCount,carrierOf,extraPieces } from './geometry.mjs';
import { normals,pieces,J,home,apply,invert,turn,available,capture,reverse,solved,scramble,serialize,deserialize,key,angles,rotate,sideOf } from './model.mjs';
import { identity,rotateExact,exactSide } from './exact.mjs';
import { sideOf as baseSide } from '../flower-copter/model.mjs';
import { decodePose as decodeBase } from '../flower-copter/exact.mjs';
import { collapse,regularSolve } from './regular.mjs';
import { solve } from './solver.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
const exported=s=>JSON.parse(JSON.stringify(serialize(s)));
test('archive 12 macro cuts fragment 125 carriers into 197 solids; jumbles legally separate them',()=>{
 assert.equal(solidCount,149);assert.equal(removedCount,24);assert.equal(carrierCount,125);
 assert.equal(extraPieces,72);assert.equal(pieces.length,197);
 const s=home(), w=scramble(s,100,seed(663)), t=apply(s,w);
 assert.equal(w.length,100);assert(solved(apply(t,reverse(w))));
 let cur=s,found=false;
 for(const m of w){
   const set=new Set(capture(cur,m.axis));
   if(carrierOf.some((c,i)=>set.has(i)&&carrierOf.some((d,j)=>c===d&&!set.has(j)&&cur[i]===cur[j])))found=true;
   cur=turn(cur,m);
 }
 assert(found);assert.equal(key(deserialize(exported(t))),key(t));
 const jumble=turn(s,{axis:0,angle:J}), blocked=normals.findIndex((_,i)=>!capture(jumble,i));
 assert(blocked>=0);assert.throws(()=>turn(jumble,{axis:blocked,angle:angles(blocked)[0]}),/blocked/);
});
test('cut signs match exact replay in a mixed state',()=>{
 for(let axis=0;axis<20;axis++)for(let i=0;i<5;i++){
   const m=rotateExact(identity,axis,i);
   assert(m.pose.every((v,j)=>rotate(identity.pose[j],normals[axis],angles(axis)[i]).every((x,k)=>Math.abs(x-v[k])<1e-10)));
 }
 const s=apply(home(),scramble(home(),30,seed(3383)));
 for(let axis=0;axis<20;axis++)for(let i=0;i<pieces.length;i++){
   const signs=pieces[i].vertices.map((_,j)=>exactSide(s[i],i,j,axis));
   assert.equal(sideOf(s[i],i,axis),signs.includes(1)&&signs.includes(-1)?-1:Number(signs.includes(1)));
 }
});
test('all 24 ordinary orientations preserve the exact base carrier action',()=>{
 const seen=new Set([identity]);
 for(const p of seen)for(const axis of [0,1,12,13])seen.add(rotateExact(p,axis,0));
 assert.equal(seen.size,24);
 for(const p of seen){
   const b=decodeBase([p.k,...p.n.map(x=>x.toString())]);
   for(let axis=0;axis<20;axis++)for(let i=0;i<pieces.length;i++)assert.equal(sideOf(p.pose,i,axis),baseSide(b,carrierOf[i],axis));
 }
});
test('history-free 120-turn ordinary import solves through a carrier handoff',()=>{
 const s=apply(home(),scramble(home(),120,seed(218),'ordinary'));
 assert(collapse(s));
 const plan=regularSolve(deserialize(exported(s)));
 assert(plan?.length);assert(solved(apply(s,plan)));
 console.log('120 ordinary turns -> %d verified moves',plan.length);
});
