import test from 'node:test';
import assert from 'node:assert/strict';
import {moves,marks,markerMaps,centers,PentultimateSuper} from './model.mjs';
import {sidePolygons,tops} from './geometry.mjs';
import {solvePentultimateSuper,phaseBasis} from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
test('twelve cap bodies each have five independent visible center markers',()=>{
 assert.equal(marks.length,60);assert.equal(sidePolygons.length,60);
 assert.equal(centers.length,12);assert.equal(tops.length,12);
 for(const [i,p] of markerMaps.entries())
   for(const [j,k] of p.entries())assert.equal(markerMaps[i^1][k],j);
 assert.equal(phaseBasis().rows.filter(Boolean).length,12);
});
test('a twisted center is unsolved even when the base looks solved',()=>{
 const raw=new PentultimateSuper().snapshot();
 raw.marks.splice(0,5,1,2,3,4,0);
 const s=new PentultimateSuper(raw);
 assert(s.base.solved);assert(!s.solved);
 const plan=solvePentultimateSuper(raw);
 assert(plan.length>0);assert(apply(s,plan).solved);
 const bad=new PentultimateSuper().snapshot();
 [bad.marks[0],bad.marks[1]]=[bad.marks[1],bad.marks[0]];
 assert.throws(()=>new PentultimateSuper(bad),/reflected, split, or assigned/);
});
test('48 layered, mixed 120–500-turn imports solve and replay every marker',()=>{
 let lo=Infinity,hi=0;
 for(let i=0;i<48;i++){
   const p=new PentultimateSuper(),rand=lcg(68649+i*431);
   const w=Array.from({length:60},()=>moves[(i%2?12:0)+Math.floor(rand()*12)]).concat(p.scramble(rand,60+i%5*95));
   const snapshot=JSON.parse(JSON.stringify(apply(p,w).snapshot())), plan=solvePentultimateSuper(snapshot);
   assert.ok(apply(new PentultimateSuper(snapshot),plan).solved,'seed '+i);
   lo=Math.min(lo,plan.length);hi=Math.max(hi,plan.length);
 }
 console.log('replay lengths',lo,hi);
});
