import assert from 'node:assert/strict';
import { Cube, scrambleMoves } from './cube.mjs';
import { solveCubeFast, solveCubeWeighted } from './full-solver.mjs';
import { PackedTurns } from './packed-turns.mjs';
import { compactWeightedPlan } from './weighted-turns.mjs';

const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const replay=(cube,moves)=>{const copy=cube.clone();for(const m of moves)copy.apply(m);return copy;};
const same=(a,b)=>a.faces.every((face,i)=>face.every((v,k)=>v===b.faces[i][k]))&&a.orientations.every((x,i)=>x===b.orientations[i]);
const compact=(plan,n)=>compactWeightedPlan(plan,n,new PackedTurns());
function verify(cube,raw){
  const packed=compact(raw,cube.size), a=replay(cube,raw), b=replay(cube,packed);
  assert(a.isSolved());assert(b.isSolved());assert.equal(new Set(b.faces.map(f=>f[0])).size,6);
  assert(same(a,b),'Compaction changed the sticker/orientation permutation.');
  return packed;
}
assert.throws(()=>solveCubeWeighted(new Cube(3)),/at least four/);
const cancelled=compact([{axis:0,layer:1,turns:1},{axis:1,layer:1,turns:2},
  {axis:1,layer:1,turns:2},{axis:0,layer:1,turns:-1}],4);
assert.equal(cancelled.length,0);
for(const n of [4,5,6,9,16]){
  const cube=new Cube(n);
  for(const m of scrambleMoves(n,rng(501*n)))cube.apply(m);
  const expected=cube.clone();
  verify(cube,solveCubeWeighted(cube));
  assert(same(cube,expected),'Input cube was mutated.');
}
const large=process.argv.includes('--large');
const baselinePath=process.env.WEIGHTED_BASELINE_MODULE;
const baseline=baselinePath?(await import(baselinePath)).solveCubeFast:null;
for(const [size,seed,expect] of [[64,65001,null],...(large?[[250,250101,930380],[250,250102,929697],[250,250103,929403]]:[])]){
  const cube=new Cube(size);
  for(const m of scrambleMoves(size,rng(seed)))cube.apply(m);
  const start=performance.now(),stock=solveCubeFast(cube);
  if(baseline)assert.deepEqual(stock.view(),baseline(cube).view(),'Default solver changed from the original revision.');
  // Count compact slabs without materializing millions of move objects.
  const count=plan=>{let total=0;for(const m of plan)total+=(m.endLayer??m.layer)-m.layer+1;return total;};
  const standard=count(verify(cube,stock));
  const weighted=verify(cube,solveCubeWeighted(cube)), measured=count(weighted);
  if(expect!==null)assert.equal(measured,expect,'Frozen weighted benchmark no longer matches.');
  assert(measured<standard);
  console.log(JSON.stringify({size,seed,standard,weighted:measured,weightedPacked:weighted.length,elapsedMs:Math.round(performance.now()-start)}));
}
console.log('Weighted solver exact full replay and cancellation compaction passed.');
