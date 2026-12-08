import assert from 'node:assert/strict';
import test from 'node:test';
import { fusedIndex,plates } from './geometry.mjs';
import { normals,pieces,J,home,apply,invert,turn,available,capture,reverse,solved,scramble,serialize,deserialize,key,angles,rotate,sideOf } from './model.mjs';
import { identity,rotateExact,exactSide } from './exact.mjs';
import { regularSolve } from './regular.mjs';
import { solve } from './solver.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
const exported=s=>JSON.parse(JSON.stringify(serialize(s)));
test('six origin planes leave 20 mobile wedges plus one permanent fused solid',()=>{
 assert.equal(normals.length,4);assert.equal(plates.length,6);assert.equal(pieces.length,21);
 assert(plates.every(x=>x.depth===0));
 const start=home(), word=scramble(start,100,seed(707)), s=apply(start,word);
 assert.equal(word.length,100);assert.equal(s[fusedIndex],start[fusedIndex]);
 assert.equal(key(deserialize(exported(s))),key(s));
 assert(solved(apply(s,reverse(word))));
});
test('independent locks, geometry and exact detents on mixed poses',()=>{
 const s=home(),m={axis:0,angle:J},t=turn(s,m);
 assert.notDeepEqual(available(t),available(s));
 const locked=normals.findIndex((_,i)=>!capture(t,i));
 assert.throws(()=>turn(t,{axis:locked,angle:Math.PI}),/blocked/);
 assert(solved(turn(t,invert(m))));
 for(let axis=0;axis<4;axis++)for(let i=0;i<5;i++){
   const p=rotateExact(identity,axis,i);
   assert(p.pose.every((v,j)=>rotate(identity.pose[j],normals[axis],angles(axis)[i]).every((x,k)=>Math.abs(x-v[k])<1e-10)));
 }
 const u=apply(s,scramble(s,29,seed(383)));
 for(let axis=0;axis<4;axis++)for(let i=0;i<pieces.length;i++){
   const signs=pieces[i].vertices.map((_,j)=>exactSide(u[i],i,j,axis));
   assert.equal(sideOf(u[i],i,axis),signs.includes(1)&&signs.includes(-1)?-1:Number(signs.includes(1)));
 }
});
test('constructive 140-turn ordinary state-only import',()=>{
 const s=apply(home(),scramble(home(),140,seed(218),'ordinary'));
 const plan=regularSolve(deserialize(exported(s)));
 assert(plan?.length&&plan.length<1200);
 assert(solved(apply(s,plan)));
});
test('all archives of mixed and layered 20-32-turn fixtures legally replay',()=>{
 for(const [ordinary,seedVal,n] of [[0,349,32],[0,81,30],[85,503,32],[85,147,30]]){
   const rng=seed(seedVal), start=apply(home(),scramble(home(),ordinary,rng,'ordinary'));
   const w=scramble(start,n,rng),s=apply(start,w);
   assert.equal(w.length,n);
   assert(new Set(w.filter(m=>m.angle!==Math.PI).map(m=>m.axis)).size>=2);
   assert(available(s).length<4);
   const plan=solve(exported(s));
   assert(plan?.length&&plan.length<1200);assert(solved(apply(s,plan)));
 }
});
