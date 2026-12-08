import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, cut, tipBevel, contains, DogicUltimate, maps, moves, orbits, stickers, visibleCount } from './model.mjs';
import { solveDogicUltimate } from './solver.mjs';
import { rotate } from '../fto/renderer.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
const shape=f=>f.color+':'+f.vertices.map(v=>v.map(x=>Math.round(x*1e7)).join(',')).sort().join('/');
test('archived vertex cuts support independently turning outer caps and middle belts',()=>{
 assert.equal(axes.length,12);assert.equal(cut,1/Math.sqrt(5));assert.equal(tipBevel,.96);
 assert.equal(visibleCount,120);
 assert.deepEqual(orbits.slice(0,2).map(o=>[o.length,o[0].filter(i=>stickers[i].painted).length]),[[60,1],[20,3]]);
 for(const [i,p] of maps.entries())assert.ok(p.every((j,k)=>p[p[p[p[j]]]]===k&&maps[i^1][j]===k));
 for(let axis=0;axis<12;axis++)for(const direction of [-1,1]){
  const f=ls=>apply(new DogicUltimate(),ls.map(layer=>({axis,direction,layer}))).snapshot();
  assert.notDeepEqual(f(['outer']),f(['inner']));
  assert.deepEqual(f(['outer','inner']),f(['wide']));
 }
});
test('all signed moves settle to the exact rotated outer and bevel surfaces',()=>{
 const p=new DogicUltimate();
 for(const m of moves){
  const next=apply(new DogicUltimate(),[m]);
  const expected=p.faces.map(f=>contains(m,f)?{...f,vertices:f.vertices.map(v=>rotate(v,axes[m.axis],m.direction*2*Math.PI/5))}:f);
  assert.deepEqual(next.faces.map(shape).sort(),expected.map(shape).sort());
 }
});
test('144 fresh mixed-layer imported states replay exactly through 512 turns',()=>{
 for(let i=0;i<144;i++){
   const p=new DogicUltimate();
   apply(p,p.scramble(lcg(16129+i),[1,3,8,24,60,96,240,512][i%8]));
   const state=JSON.parse(JSON.stringify(p.snapshot()));
   const plan=solveDogicUltimate(state);
   assert.ok(plan.length<1150);
   assert.equal(apply(new DogicUltimate(state),plan).solved,true,'seed '+i);
 }
});
test('an inner-only input requires the independent inner-belt move',()=>{
 const p=new DogicUltimate(), move={axis:5,layer:'inner',direction:1};
 p.turn(move);assert.equal(p.solved,false);
 assert.deepEqual(solveDogicUltimate(p.snapshot()),[{...move,direction:-1}]);
});
