import test from 'node:test';
import assert from 'node:assert/strict';
import {axes,stickers,maps,parts,centerGroups,poseCounts,PentultimateMasterUltimate} from './model.mjs';
import {solvePentultimateMasterUltimate,phaseBasis} from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
test('18 archived detents permute 360 actual painted panels without splitting any rigid carrier',()=>{
 assert.equal(axes.length,18);assert.equal(stickers.length,360);
 assert.deepEqual(parts.map(o=>[o.length,o[0].length]),[[20,6],[12,5],[60,2],[30,2]]);
 assert.ok(poseCounts.every(x=>x===60));
 for(const [i,p] of maps.entries())for(const [j,k] of p.entries())
   assert.equal(maps[i^1][k],j);
 assert.equal(phaseBasis().rows.filter(Boolean).length,12);
});
test('independently twisted center is reachable and base-solved but not Ultimate-solved',()=>{
 const home=new PentultimateMasterUltimate().snapshot();
 const [g]=centerGroups;
 g.forEach((i,k)=>home.permutation[i]=g[(k+1)%5]);
 const p=new PentultimateMasterUltimate(home);
 assert(p.base.solved);assert(!p.solved);
 assert(apply(p,solvePentultimateMasterUltimate(home)).solved);
 [home.permutation[g[0]],home.permutation[g[1]]]=[home.permutation[g[1]],home.permutation[g[0]]];
 assert.throws(()=>new PentultimateMasterUltimate(home),/split, reflected/);
});
test('48 layered mixed imports of 120–500 legal turns undo all panels exactly',()=>{
 let lo=Infinity,hi=0;
 for(let i=0;i<48;i++){
   const p=new PentultimateMasterUltimate(),rand=lcg(81039+i*409);
   const opts=p.scramble(rand,60).map(m=>i%2?{...m,axis:m.axis%6+12}:{...m,axis:m.axis%12});
   const w=opts.concat(p.scramble(rand,60+i%5*95));
   const snapshot=JSON.parse(JSON.stringify(apply(p,w).snapshot())), plan=solvePentultimateMasterUltimate(snapshot);
   assert(apply(new PentultimateMasterUltimate(snapshot),plan).solved,'seed '+i);
   lo=Math.min(lo,plan.length);hi=Math.max(hi,plan.length);
 }
 console.log('replay lengths',lo,hi);
});
