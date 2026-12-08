import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, angle, contains, core, Kilohexaminx, maps, moves, slots } from './model.mjs';
import { solveKilohexaminx } from './solver.mjs';
import { rotate } from '../fto/renderer.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
const k=p=>p.map(v=>Math.round(v*1e7)).join(',');
const shape=faces=>faces.map(f=>f.color+':'+f.vertices.map(k).sort().join(';')).sort();
test('archived six-color shell has twenty rigid pieces and twelve oblique outer moves',()=>{
 assert.equal(axes.length,12);assert.equal(slots.length,20);assert.equal(core.length,12);
 assert.deepEqual(slots.map(c=>c.faces.filter(f=>f.painted).length),Array(8).fill(3).concat(Array(12).fill(2)));
 for(const [id,p] of maps.entries()){
  assert.equal(p.filter((v,i)=>v!==i).length,15);
  assert.ok(p.every((v,i)=>p[p[p[p[v]]]]===i&&maps[id^1][v]===i));
 }
});
test('end-of-turn frames match exact rotated solid geometry, not just recoloring',()=>{
 const original=new Kilohexaminx(), faces=original.faces;
 const max=fs=>Math.max(...fs.flatMap(f=>f.vertices.flat().map(Math.abs)));
 assert.ok(Math.abs(max(faces)-1)<1e-8);
 for(const m of moves){
  const before=faces.map(f=>contains(m,f)?{...f,vertices:f.vertices.map(p=>rotate(p,axes[m.axis],m.direction*angle))}:f);
  const p=apply(new Kilohexaminx(),[m]), after=p.faces;
  assert.deepEqual(shape(before),shape(after));
  assert.ok(max(after)>1.5,'a genuine 72° state protrudes past the solved cube bounds');
 }
});
test('144 fresh shape-shifted JSON imports solve through scramble depth 480',()=>{
 for(let i=0;i<144;i++){
  const p=new Kilohexaminx();apply(p,p.scramble(lcg(5103+i),[1,3,7,16,30,60,180,480][i%8]));
  const state=JSON.parse(JSON.stringify(p.snapshot()));
  const plan=solveKilohexaminx(state);
  assert.ok(plan.length<700);
  assert.equal(apply(new Kilohexaminx(state),plan).solved,true,'seed '+i);
 }
});
test('split and mirrored corner imports do not enter the simulator',()=>{
 const state=new Kilohexaminx().snapshot();
 [state.permutation[0],state.permutation[1]]=[state.permutation[1],state.permutation[0]];
 assert.throws(()=>new Kilohexaminx(state),/mirror/);
});
