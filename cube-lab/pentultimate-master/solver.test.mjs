import test from 'node:test';
import assert from 'node:assert/strict';
import { axes,moves,maps,orbits,pieces,PentultimateMaster,stickers } from './model.mjs';
import {solvePentultimateMaster} from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
test('twelve outer layers and six central slices preserve the 122-piece geometry',()=>{
 assert.equal(axes.length,18);
 assert.equal(stickers.length,192);
 assert.equal(pieces.length,122);
 assert.deepEqual(orbits.map(o=>[o.length,o[0].length]),[[20,3],[12,1],[60,1],[30,2]]);
 for(const [i,p] of maps.entries()){
   assert.ok(p.filter((v,j)=>v!==j).length>0);
   assert.ok(p.every((j,a)=>maps[i^1][j]===a&&p[p[p[p[j]]]]===a));
 }
 assert.equal(new PentultimateMaster().turn({axis:0,direction:0.5}),false);
 assert.equal(new PentultimateMaster().turn({axis:18,direction:1}),false);
});
test('48 history-free imports at depth 120–500 get exact full replays',()=>{
 let lo=Infinity,hi=0;
 for(let i=0;i<48;i++){
   const p=new PentultimateMaster(),rand=lcg(11138+i*431);
   const w=Array.from({length:60},()=>moves[(i%2?24:0)+Math.floor(rand()*12)]).concat(p.scramble(rand,60+i%5*95));
   const snapshot=JSON.parse(JSON.stringify(apply(p,w).snapshot()));
   const plan=solvePentultimateMaster(snapshot);
   assert.ok(apply(new PentultimateMaster(snapshot),plan).solved,'seed '+i);
   assert.ok(plan.length<5000);lo=Math.min(lo,plan.length);hi=Math.max(hi,plan.length);
 }
 console.log('replay lengths',lo,hi);
});
test('invalid reflected, parity and twist imports are rejected',()=>{
 const p=new PentultimateMaster().snapshot(), [a,b,c]=orbits[0][0], [j,k]=orbits[1].flat(),q=p.permutation;
 [q[a],q[b]]=[b,a];
 assert.throws(()=>solvePentultimateMaster(p),/reflected/);
 [q[a],q[b],q[c]]=[b,c,a];
 assert.throws(()=>solvePentultimateMaster(p),/twists/);
 [q[a],q[b],q[c]]=[a,b,c];[q[j],q[k]]=[k,j];
 assert.throws(()=>solvePentultimateMaster(p),/parity/);
});
