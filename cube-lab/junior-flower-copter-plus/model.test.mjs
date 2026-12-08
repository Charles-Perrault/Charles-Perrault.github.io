import test from 'node:test';
import assert from 'node:assert/strict';
import {info,axes,poseSlot,orientations} from './geometry.mjs';
import {home,apply,moveDefs,scramble,capture,turn,solved,invert} from './model.mjs';
import {orbits,solveTables,solve,validate} from './solver.mjs';
const deterministic=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
test('archive cap inventory, family incidence, and exact detent legality',()=>{
 assert.equal(info.length,147);assert.equal(orientations.length,24);assert.equal(axes.length,26);
 assert.deepEqual(Array.from({length:4},(_,i)=>info.filter(({mask})=>mask.toString(2).replaceAll('0','').length===i).length),[1,26,72,48]);
 assert.deepEqual(Array.from({length:3},(_,i)=>new Set(axes.slice([0,12,20][i],[12,20,26][i]).map((_,j)=>capture(home(),[0,12,20][i]+j).length)).size),[1,1,1]);
 for(const m of moveDefs){
   const h=home(),out=turn(h,m),order=m.axis<12?2:m.axis<20?3:4;
   assert.equal(solved(out),false);assert.equal(solved(turn(out,invert(m))),true);
   assert.equal(solved(apply(h,Array(order).fill(m))),true);
   assert.equal(solved(apply(h,Array(order-1).fill(m))),false);
 }
 assert.throws(()=>turn(home(),{axis:20,direction:.5}),/detent/);
 for(const orbit of orbits)for(const i of orbit)assert.equal(new Set(poseSlot.map(p=>p[i])).size,24);
});
test('five independent alternating slot groups have exhaustive three-cycle coverage',()=>{
 assert.deepEqual(orbits.map(x=>x.length),[24,24,24,24,24]);
 assert.deepEqual(solveTables().map(x=>x.count),Array(5).fill(12144));
 const illegal=Array.from(home()), [a,b]=orbits[1];
 illegal[a]=poseSlot.findIndex(p=>p[a]===b);illegal[b]=poseSlot.findIndex(p=>p[b]===a);
 assert.throws(()=>validate(illegal),/parities/);
});
test('eight deep mixed history-free imported states replay to an exact solve',()=>{
 for(let i=0;i<8;i++){
   const random=deterministic(0x985fd13+i*10087),prefix=m=>i%2?m.axis<20:m.axis>=20;
   const choices=moveDefs.filter(prefix);
   const w=Array.from({length:90},()=>choices[Math.floor(random()*choices.length)]).concat(scramble(160+i*20,random));
   assert.equal(new Set(w.map(m=>m.axis)).size,26);
   const snapshot=JSON.parse(JSON.stringify(Array.from(apply(home(),w))));
   const start=performance.now(),plan=solve(snapshot),replay=apply(validate(snapshot),plan);
   assert(solved(replay));assert(plan.length<4000);
   console.log('seed',i,'input',w.length,'replay',plan.length,'ms',Math.round(performance.now()-start));
 }
});
