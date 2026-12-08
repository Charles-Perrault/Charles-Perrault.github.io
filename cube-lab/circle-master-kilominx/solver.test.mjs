import test from 'node:test';
import assert from 'node:assert/strict';
import {dot,key,pieces,axes,planeCuts,moves,home,turn,valid,solved,colorSlots,poseVector,slotAt,geometryCounts} from './model.mjs';
import {solve,phaseTables} from './solver.mjs';
import {groups} from './algebra.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
test('archive signed bands preserve the exact full shell and couple circle with separate layer',()=>{
 assert.deepEqual(geometryCounts,{core:242,patches:312,coreColored:80,patchColored:180});
 assert.equal(moves.length,48);assert.equal(colorSlots.length,260);
 assert.deepEqual(groups.map(o=>[o.length,o[0].length]),[[20,3],[60,2],[60,1],[60,1],[20,3]]);
 for(const [i,m] of moves.entries()){
   assert.equal(m.layers.includes(3),false);
   let s=turn(home(),i);
   assert(valid(s));
   const captured=pieces.filter(p=>s[p.id]!==0);
   assert(captured.length);
   for(const p of pieces){
     const coords=p.vertices.map(v=>dot(v,m.n)),min=Math.min(...coords),max=Math.max(...coords);
     assert(planeCuts.every(x=>!(min<x-1e-7&&max>x+1e-7)));
     const layer=planeCuts.filter(d=>dot(p.center,m.n)>d+2e-8).length;
     assert.equal(s[p.id]!==0,m.layers.includes(layer));
   }
   if(m.layers.length===2){
     assert(captured.some(p=>p.circle));
     assert(captured.some(p=>!p.circle));
   }
   assert.deepEqual(turn(s,m.inverse),home());
   for(let i=0;i<4;i++)s=turn(s,m.inverse^1);
   assert.deepEqual(s,home());
 }
});
test('four constructive conjugation tables cover oriented tips, corners, ribbons and wings',()=>{
 assert.deepEqual(phaseTables().map(x=>x.count),[184680,205320,184680,205320]);
});
test('24 history-free imports of 180–525 legal turns complete exact physical replay',()=>{
 let lo=Infinity,hi=0;
 for(let i=0;i<24;i++){
   const random=lcg(74947+i*967),phase=i%2?moves.filter(m=>m.layers.length===2):moves.filter(m=>m.layers.length===1);
   let s=home();const n=180+i*15;
   for(let j=0;j<n;j++){
     const pool=j<70?phase:moves,m=pool[Math.floor(random()*pool.length)];
     s=turn(s,m.inverse^1);
   }
   const snapshot=JSON.parse(JSON.stringify(s));assert(valid(snapshot));
   const w=solve(snapshot);assert(w.length>0&&w.length<6000);
   const out=w.reduce((state,m)=>turn(state,m),snapshot);
   assert(solved(out));
   assert(valid(out));lo=Math.min(lo,w.length);hi=Math.max(hi,w.length);
 }
 console.log('replay lengths',lo,hi);
});
