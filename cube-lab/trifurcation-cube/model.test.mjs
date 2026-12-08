import assert from 'node:assert/strict';
import test from 'node:test';
import { normals, depth, pieces, A1, A2, home, apply, turn, capture, available, scramble, reverse, solved, key, serialize, sideOf } from './model.mjs';
import { solve,validate } from './solver.mjs';
import { identity, rotateExact, exactSide } from './exact.mjs';
import { rotate } from './geometry.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
const clean=s=>JSON.parse(JSON.stringify(serialize(s)));
test('archive shape, exact rotor geometry, detents, hard locks and inverse turns',()=>{
 const start=home();
 assert.equal(normals.length,24);assert.equal(new Set(normals.map(p=>p.join())).size,24);
 assert.equal(depth,1.33345);assert.equal(pieces.length,69);
 assert(Math.abs(A1+2*A2-2*Math.PI)<1e-12);
 assert.equal(available(start).length,24);
 const moved=turn(start,{axis:0,angle:A1});
 assert(!solved(moved));
 const blocked=normals.findIndex((_,i)=>!capture(moved,i));assert(blocked>=0);
 assert.throws(()=>turn(moved,{axis:blocked,angle:A1}),/blocked/);
 assert.throws(()=>turn(start,{axis:0,angle:Math.PI/2}),/blocked/);
 assert(solved(apply(start,[{axis:0,angle:A1},{axis:0,angle:A2},{axis:0,angle:A2}])));
 const word=scramble(start,70,seed(774));
 assert.equal(key(apply(apply(start,word),reverse(word))),key(start));
});
test('every detent matrix matches the geometric angle; exact cut tests agree away from seams',()=>{
 const sizes=[A1,A2,-A2,-A1];
 for(let j=0;j<96;j++){
   const axis=normals[Math.floor(j/4)],m=rotateExact(identity,j);
   assert(m.pose.every((v,i)=>rotate(identity.pose[i],axis,sizes[j%4]).every((x,k)=>Math.abs(x-v[k])<1e-10)));
 }
 const s=apply(home(),scramble(home(),22,seed(410)));
 for(let axis=0;axis<normals.length;axis++)for(let i=0;i<pieces.length;i++){
   const signs=pieces[i].vertices.map((_,j)=>exactSide(s[i],i,j,axis));
   const hi=signs.includes(1),lo=signs.includes(-1);
   assert.equal(sideOf(s[i],i,axis),hi&&lo?-1:Number(hi));
 }
 assert.equal(key(validate(clean(s))),key(s));
});
test('validates poses and solves a consecutive same-axis case in exact fallback',()=>{
 const s=clean(home());s[0][1]="-1";
 assert.throws(()=>validate(s),/reflected/);
 const m={axis:0,angle:A1}, mixed=apply(home(),[m,m]);
 const sol=solve(clean(mixed),()=>{},{beamWidths:[],exactDepth:2});
 assert(sol);assert(solved(apply(mixed,sol)));
});
test('state-only solver returns checked legal plans for seeded shape-shifted imports',()=>{
 for(const [i,n] of [[2,6],[3,7],[4,8],[23,8],[91,8],[443,8],[633,9],[7,10],[49,10]]){
   const s=apply(home(),scramble(home(),n,seed(i))),ms=Date.now();
   const sol=solve(clean(s),()=>{},{exactDepth:0});
   assert(sol&&sol.length>0);assert(solved(apply(s,sol)));
   console.log('seed %d, %d-turn scramble: %d verified moves in %dms',i,n,sol.length,Date.now()-ms);
 }
});
