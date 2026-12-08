import test from 'node:test';
import assert from 'node:assert/strict';
import { faces, destinations, SkewbCompy, stickerOrbits, pieceOf, moves } from './model.mjs';
import { solveSkewbCompy } from './solver.mjs';
function lcg(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);}
function apply(model,word){for(const move of word)assert.equal(model.turn(move),true);return model;}
test('physical 4-band geometry and exact order-three turn maps',()=>{
 assert.equal(faces.length,126);
 assert.equal(new Set(pieceOf).size,86);
 assert.deepEqual(stickerOrbits.map(s=>s.length),[12,12,12,12,12,12,12,12,12,12,6]);
 for(const [i,p] of destinations.entries()){
   assert.equal(p.filter((j,k)=>j!==k).length,[24,39,63][Math.floor(i%6/2)]);
   assert.ok(p.every((j,k)=>p[p[j]]===k));
   assert.ok(p.every((j,k)=>destinations[i^1][j]===k));
 }
 for(let corner=0;corner<8;corner++)for(const direction of [-1,1]){
   const cap={corner,direction,layer:'outer'}, middle={corner,direction,layer:'inner'}, wide={corner,direction,layer:'wide'};
   assert.deepEqual(apply(new SkewbCompy(),[cap,middle]).snapshot(),apply(new SkewbCompy(),[wide]).snapshot());
 }
});
test('isolated shallow tips are not legal moves',()=>{
 const a=new SkewbCompy();
 assert.equal(a.turn({corner:0,direction:1,layer:'tip'}),false);
 assert.equal(a.solved,true);
});
test('each of the 48 labeled move inputs is exactly solvable',()=>{
 for(const m of moves){
   const start=apply(new SkewbCompy(),[m]).snapshot();
   assert.equal(apply(new SkewbCompy(start.permutation),solveSkewbCompy(start)).solved,true);
 }
});
test('96 fresh hardware-model scrambles solve from exact JSON states',()=>{
 for(let seed=1;seed<=96;seed++){
   const p=new SkewbCompy(), length=[1,3,8,24,48,96,160,256][seed%8];
   apply(p,p.scramble(lcg(seed),length));
   const snapshot=JSON.parse(JSON.stringify(p.snapshot()));
   const plan=solveSkewbCompy(snapshot);
   assert.ok(plan.length<1800);
   const q=apply(new SkewbCompy(snapshot.permutation),plan);
   assert.equal(q.solved,true,'seed '+seed);
 }
});

test('literal archive has six bands and independently twisting shallow tips',async()=>{
 const { ArchivedSkewbCompy, archiveFaces, archiveMoves } = await import('./model.mjs');
 const { solveArchivedSkewbCompy } = await import('./solver.mjs');
 assert.equal(archiveFaces.length,150);
 const a=new ArchivedSkewbCompy();
 const tip={corner:0,layer:'tip',direction:1};
 a.turn(tip);
 assert.ok(a.snapshot().permutation.every((i,k)=>i===k));
 assert.equal(a.snapshot().tips.filter((i,k)=>i!==k).length,3);
 assert.deepEqual(solveArchivedSkewbCompy(a.snapshot()),[{...tip,direction:-1}]);
 for(const m of archiveMoves){
   const b=new ArchivedSkewbCompy();b.turn(m);
   b.turn(m);b.turn(m);
   assert.equal(b.solved,true);
 }
 for(let seed=1;seed<=64;seed++){
   const p=new ArchivedSkewbCompy(), length=[1,8,24,48,96,256][seed%6];
   apply(p,p.scramble(lcg(seed),length));
   const snapshot=JSON.parse(JSON.stringify(p.snapshot()));
   const plan=solveArchivedSkewbCompy(snapshot);
   assert.equal(apply(new ArchivedSkewbCompy(snapshot.permutation,snapshot.tips),plan).solved,true);
 }
});
