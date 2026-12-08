import assert from 'node:assert/strict';
import test from 'node:test';
import { baseCount,addedParts,carrierOf,regions,plates } from './sphere.mjs';
import { A1,A2,home,apply,turn,available,capture,reverse,solved,scramble,serialize,deserialize,key } from './model.mjs';
import { solve } from './solver.mjs';
const seed=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};
const exported=s=>JSON.parse(JSON.stringify(serialize(s)));
test('117 exact spherical solids and two documented detents on each of 24 oriented axes',()=>{
 assert.equal(baseCount,69);assert.equal(addedParts,48);assert.equal(regions.length,117);assert.equal(plates.length,24);
 assert.equal(available(home()).length,24);
 assert(Math.abs(A1+2*A2-2*Math.PI)<1e-12);
 const s=turn(home(),{axis:5,angle:A1}), blocked=plates.findIndex((_,i)=>!capture(s,i));
 assert(blocked>=0);
 assert.throws(()=>turn(s,{axis:blocked,angle:A1}),/blocked/);
 const word=scramble(s,100,seed(41));assert.equal(word.length,100);
 assert.equal(key(apply(apply(s,word),reverse(word))),key(s));
 assert.equal(key(deserialize(exported(s))),key(s));
});
test('an exact legal turn separates fragments glued together in the base puzzle',()=>{
 const s=home(), w=scramble(s,20,seed(2)),p=apply(s,w.slice(0,12)), move=w[12];
 const cap=new Set(capture(p,move.axis));
 const moved=carrierOf.findIndex((carrier,i)=>cap.has(i)&&carrierOf.some((b,j)=>b===carrier&&!cap.has(j)&&p[i]===p[j]));
 assert(moved>=0);
 assert.throws(()=>turn(p,{...move,angle:Math.PI/2}),/blocked/);
 const after=turn(p,move);
 assert.notEqual(after[moved],p[moved]);
 assert.equal(key(apply(after,reverse(w.slice(0,13)))),key(s));
});
test('deep state-only solver independently routes a locked mixed-axis pose',()=>{
 const w=scramble(home(),30,seed(81)),s=apply(home(),w), t=Date.now();
 assert.equal(w.length,30);
 assert(new Set(w.map(m=>m.axis)).size>=14);
 assert(available(s).length<12);
 const plan=solve(exported(s),()=>{},{exactDepth:0});
 assert(plan?.length);assert(solved(apply(s,plan)));
 console.log('30 turns -> %d verified moves, %dms',plan.length,Date.now()-t);
});
