import test from 'node:test';
import assert from 'node:assert/strict';
import { angle, axes, centers, contains, cut, Hexaminx, maps, moves, slots } from './model.mjs';
import { solveHexaminx } from './solver.mjs';
import { dot,cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
const polygon=f=>f.color+';'+f.vertices.map(p=>p.map(x=>Math.round(1e7*x)).join(',')).sort().join('/');
test('both archives use the same exact cut and signed 72° maps',()=>{
 const a=Math.atan(2)/2;
 assert.ok(Math.abs(cut-1/(Math.sin(a)+Math.cos(a)))<1e-10);
 assert.equal(axes.length,12);assert.equal(centers.length,12);assert.equal(slots.length,50);
 assert.equal(slots.filter(s=>s.frame.length===3).length,20);
 const model=new Hexaminx(), area=model.faces.filter(f=>f.painted).reduce((z,q)=>z+.5*Math.abs(q.vertices.reduce((a,v,i)=>a+dot(q.normal,cross(v,q.vertices[(i+1)%q.vertices.length])),0)),0);
 assert.ok(Math.abs(area-24)<1e-9);
 for(const [id,p] of maps.entries()){
   assert.equal(p.filter((v,i)=>v!==i).length,25);
   assert.ok(p.every((v,i)=>p[p[p[p[v]]]]===i&&maps[id^1][v]===i));
 }
});
test('all legal turns match rigid-face geometry exactly, and the Void segments are absent',()=>{
 const regular=new Hexaminx(), holey=new Hexaminx({variant:'void'});
 assert.equal(regular.faces.length-holey.faces.length,centers.reduce((n,c)=>n+c.faces.length,0));
 for(const variant of ['regular','void'])for(const m of moves){
  const p=new Hexaminx({variant}), pose=p.faces;
  const expected=pose.map(f=>contains(m,f)?{...f,vertices:f.vertices.map(v=>rotate(v,axes[m.axis],m.direction*angle))}:f);
  p.turn(m);
  assert.deepEqual(p.faces.map(polygon).sort(),expected.map(polygon).sort());
  assert.ok(p.faces.some(f=>f.vertices.some(v=>v.some(x=>Math.abs(x)>1.5))));
 }
});
test('160 fresh no-history imports solve and replay in regular and Void modes',()=>{
 for(const variant of ['regular','void'])for(let i=0;i<80;i++){
   const p=new Hexaminx({variant});apply(p,p.scramble(lcg(100616+i),[1,3,7,16,30,60,180,520][i%8]));
   const snapshot=JSON.parse(JSON.stringify(p.snapshot()));
   const plan=solveHexaminx(snapshot);
   assert.ok(plan.length<(variant==='regular'?2100:1500));
   assert.equal(apply(new Hexaminx(snapshot),plan).solved,true,variant+' seed '+i);
 }
});
test('all center-only orientations receive a legally replayed solve',()=>{
 const p=new Hexaminx(), state=p.snapshot();
 state.twists=state.twists.map((_,i)=>(i+1)%5);
 const chosen=new Hexaminx(state);
 assert.equal(apply(chosen,solveHexaminx(state)).solved,true);
});
