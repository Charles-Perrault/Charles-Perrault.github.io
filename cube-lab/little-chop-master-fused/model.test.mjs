import assert from 'node:assert/strict';
import test from 'node:test';
import { fusedIndex } from './geometry.mjs';
import { normals,pieces,J,home,apply,invert,turn,available,capture,reverse,solved,scramble,serialize,deserialize,key,angles,rotate,sideOf } from './model.mjs';
import { identity,rotateExact,exactSide } from './exact.mjs';
import { ranks,regularSolve } from './regular.mjs';
import { solve } from './solver.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
const exported=s=>JSON.parse(JSON.stringify(serialize(s)));
test('archive cut layout, mechanically locked cap, and lossless inverse replay',()=>{
 assert.equal(normals.length,4);assert.equal(pieces.length,90);
 const start=home();
 assert.deepEqual(available(start),[0,1,2,3]);
 const move={axis:0,angle:J},j=turn(start,move);
 assert(available(j).length<4);assert(!solved(j));assert(solved(turn(j,invert(move))));
 const blocked=normals.findIndex((_,i)=>!capture(j,i));
 assert.throws(()=>turn(j,{axis:blocked,angle:Math.PI}),/blocked/);
 const word=scramble(start,100,seed(707)),s=apply(start,word);
 assert.equal(word.length,100);assert.equal(s[fusedIndex],start[fusedIndex]);
 assert.equal(key(deserialize(exported(s))),key(s));
 assert(solved(apply(s,reverse(word))));
});
test('exact half-turn and jumble matrices match rigid geometry; near planes agree with exact signs',()=>{
 for(let axis=0;axis<4;axis++)for(let i=0;i<5;i++){
   const m=rotateExact(identity,axis,i);
   assert(m.pose.every((v,j)=>rotate(identity.pose[j],normals[axis],angles(axis)[i]).every((x,k)=>Math.abs(x-v[k])<1e-10)));
 }
 const s=apply(home(),scramble(home(),30,seed(837)));
 for(let axis=0;axis<4;axis++)for(let i=0;i<pieces.length;i++){
   const signs=pieces[i].vertices.map((_,j)=>exactSide(s[i],i,j,axis));
   assert.equal(sideOf(s[i],i,axis),signs.includes(1)&&signs.includes(-1)?-1:Number(signs.includes(1)));
 }
});
test('regular solver proves both orientation ranks and replays a 120-turn state-only import',()=>{
 assert.deepEqual(ranks(),[7,3]);
 const s=apply(home(),scramble(home(),120,seed(218),'ordinary'));
 const plan=regularSolve(deserialize(exported(s)));
 assert(plan?.length&&plan.length<20000);
 assert(solved(apply(s,plan)));
 console.log('120 ordinary turns -> %d verified moves',plan.length);
});
test('85+30 mixed from an independent start: verified state-only route through multi-axis jumbles',()=>{
 const rng=seed(81);
 const cur=apply(home(),scramble(home(),85,rng,'ordinary')),w=scramble(cur,30,rng),s=apply(cur,w);
 assert.equal(w.length,30);
 assert(new Set(w.filter(m=>m.angle!==Math.PI).map(m=>m.axis)).size>=2);
 assert(available(s).length<4);
 const plan=solve(exported(s));
 assert(plan?.length&&plan.length<20000);assert(solved(apply(s,plan)));
 console.log('85+30 layered turns -> %d verified moves',plan.length);
});
