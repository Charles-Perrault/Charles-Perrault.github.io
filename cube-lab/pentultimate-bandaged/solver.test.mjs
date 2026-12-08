import test from 'node:test';
import assert from 'node:assert/strict';
import { axes,moves,maps,orbits,pieces,PentultimateBandaged,stickers } from './model.mjs';
import {solvePentultimateBandaged} from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
test('three 72-degree hemispheres preserve the 26-piece fused geometry',()=>{
 assert.equal(axes.length,3);
 assert.equal(stickers.length,72);
 assert.equal(pieces.length,26);
 assert.deepEqual(orbits.map(o=>[o.length,o[0].length]),[[1,15],[16,3],[9,1]]);
 for(const [i,p] of maps.entries()){
   assert.equal(p.filter((v,j)=>v!==j).length,35);
   assert.ok(p.every((j,a)=>maps[i^1][j]===a&&p[p[p[p[j]]]]===a));
 }
 assert.equal(new PentultimateBandaged().turn({axis:0,direction:0.5}),false);
 assert.equal(new PentultimateBandaged().turn({axis:3,direction:1}),false);
});
test('48 history-free imports at depth 120–500 get exact full replays',()=>{
 let lo=Infinity,hi=0;
 for(let i=0;i<48;i++){
   const p=new PentultimateBandaged(),rand=lcg(11138+i*431);
   const w=Array.from({length:60},()=>moves[(i%2?2:0)+Math.floor(rand()*4)]).concat(p.scramble(rand,60+i%5*95));
   const snapshot=JSON.parse(JSON.stringify(apply(p,w).snapshot()));
   const plan=solvePentultimateBandaged(snapshot);
   assert.ok(apply(new PentultimateBandaged(snapshot),plan).solved,'seed '+i);
   assert.ok(plan.length<1500);lo=Math.min(lo,plan.length);hi=Math.max(hi,plan.length);
 }
 console.log('replay lengths',lo,hi);
});
test('invalid reflected, parity and twist imports are rejected',()=>{
 const p=new PentultimateBandaged().snapshot(), [a,b,c]=orbits[1][0], [j,k]=orbits[2].flat(),q=p.permutation;
 [q[a],q[b]]=[b,a];
 assert.throws(()=>solvePentultimateBandaged(p),/reflected/);
 [q[a],q[b],q[c]]=[b,c,a];
 assert.throws(()=>solvePentultimateBandaged(p),/twists/);
 [q[a],q[b],q[c]]=[a,b,c];[q[j],q[k]]=[k,j];
 assert.throws(()=>solvePentultimateBandaged(p),/parity/);
});
