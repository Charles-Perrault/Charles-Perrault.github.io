import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, geometries, Rediminx } from './model.mjs';
import { solveRediminx } from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
function play(work,word){
 for(const m of word)assert.equal(work.turn(m),true);
 return work;
}
test('the archives define 20 axes, movable rings only on Master, and exact signed cycles',()=>{
 assert.equal(axes.length,20);
 const {ordinary,master}=geometries;
 assert.deepEqual(ordinary.cuts,[.79]);assert.deepEqual(master.cuts,[.77,.83]);
 assert.equal(ordinary.surfaces.length,240);assert.equal(master.surfaces.length,540);
 assert.equal(new Set(ordinary.surfaces.map(s=>s.piece)).size,51);
 assert.equal(new Set(master.surfaces.map(s=>s.piece)).size,161);
 for(const g of [ordinary,master])for(const [i,p] of g.destinations.entries()){
   assert.ok(p.every((j,k)=>p[p[j]]===k));
   assert.ok(p.every((j,k)=>g.destinations[i^1][j]===k));
 }
 for(let axis=0;axis<20;axis++)for(const direction of [-1,1]){
   const m={axis,direction};
   const apply=ls=>play(new Rediminx({kind:'master'}),ls.map(layer=>({...m,layer}))).snapshot();
   assert.deepEqual(apply(['inner','outer']),apply(['wide']));
 }
});
for(const [kind,count] of [['ordinary',96],['master',48]]){
 test(kind+' finds exact full plans from '+count+' fresh imported JSON states',()=>{
  for(let i=1;i<=count;i++){
   const p=new Rediminx({kind}),length=[1,3,8,24,64,128,200,320][i%8];
   play(p,p.scramble(lcg(i),length));
   const snapshot=JSON.parse(JSON.stringify(p.snapshot()));
   const plan=solveRediminx(snapshot);
   assert.ok(plan.length<(kind==='ordinary'?850:3600));
   assert.equal(play(new Rediminx(snapshot),plan).solved,true,'seed '+i);
  }
 });
}
test('unreachable label mixtures do not return an unverified solve',()=>{
 const p=new Rediminx(), snapshot=p.snapshot();
 [snapshot.permutation[0],snapshot.permutation[1]]=[snapshot.permutation[1],snapshot.permutation[0]];
 assert.throws(()=>solveRediminx(snapshot));
});
