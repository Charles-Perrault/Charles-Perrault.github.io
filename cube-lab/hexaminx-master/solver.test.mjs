import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, centers, contains, cuts, angle, HexaminxMaster, maps, moves, orbits, pieces, slots, stickers } from './model.mjs';
import { solveHexaminxMaster } from './solver.mjs';
import { rotate } from '../fto/renderer.mjs';
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(model,word)=>{for(const m of word)assert.equal(model.turn(m),true);return model;};
const shape=f=>f.color+';'+f.vertices.map(p=>p.map(x=>Math.round(1e7*x)).join(',')).sort().join('/');
test('twelve 5-fold axes carry independent archived inner and outer layers',()=>{
 assert.equal(axes.length,12);assert.equal(centers.length,12);assert.equal(slots.length,230);assert.equal(stickers.length,600);
 assert.equal(cuts[0],1/(Math.cos(Math.atan(2)/2)+Math.sin(Math.atan(2)/2)));
 assert.ok(Math.abs(cuts[1]-cuts[0]-.082)<1e-10);
 assert.deepEqual(orbits.map(o=>[o.length,pieces[o[0]].length]),[[60,2],[60,3],[30,2],[60,3],[20,3]]);
 for(const [i,p] of maps.entries())assert.ok(p.every((v,j)=>p[p[p[p[v]]]]===j&&maps[i^1][v]===j));
 for(let axis=0;axis<12;axis++)for(const direction of [-1,1]){
  const model=ls=>apply(new HexaminxMaster(),ls.map(layer=>({axis,direction,layer})));
  const outer=model(['outer']).snapshot(),inner=model(['inner']).snapshot();
  assert.notDeepEqual(outer.permutation,inner.permutation);
  assert.ok(inner.twists.every(x=>!x));
  assert.deepEqual(model(['outer','inner']).snapshot(),model(['wide']).snapshot());
 }
});
test('all signed inner/outer/wide rotations have exact mesh continuity',()=>{
 const p=new HexaminxMaster(),original=p.faces;
 for(const move of moves){
  const q=new HexaminxMaster();
  q.turn(move);
  const predicted=original.map(f=>contains(move,f)?{...f,vertices:f.vertices.map(v=>rotate(v,axes[move.axis],move.direction*angle))}:f);
  assert.deepEqual(q.faces.map(shape).sort(),predicted.map(shape).sort());
  assert.ok(q.faces.some(f=>f.vertices.some(v=>v.some(s=>Math.abs(s)>1.1))));
 }
});
test('96 independent JSON imports solve and replay through 512 turns',()=>{
 for(let i=0;i<96;i++){
  const p=new HexaminxMaster();apply(p,p.scramble(random(32855+i),[1,3,8,22,45,96,180,512][i%8]));
  const state=JSON.parse(JSON.stringify(p.snapshot()));
  const plan=solveHexaminxMaster(state);
  assert.ok(plan.length<4900);
  assert.equal(apply(new HexaminxMaster(state),plan).solved,true,'seed '+i);
 }
});
test('an inner-only scramble cannot be solved by the outer projection alone',()=>{
 const model=new HexaminxMaster();
 model.turn({axis:4,direction:1,layer:'inner'});
 assert.equal(model.solved,false);
 const plan=solveHexaminxMaster(model.snapshot());
 assert.deepEqual(plan,[{axis:4,direction:-1,layer:'inner'}]);
});
