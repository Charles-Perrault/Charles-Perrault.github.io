import {test} from 'node:test';
import assert from 'node:assert/strict';
import {home,actions,pieces,poses,apply,solved,turn,read,write,scramble} from './model.mjs';
import {solve} from './solver.mjs';
test('four distinct archived 120-degree operations, genuine shape change, and legal inverses',()=>{
 assert.equal(pieces.length,15);
 assert.equal(pieces.filter(p=>p.faces.some(f=>f.color)).length,14);
 const spike=home();
 const keys=new Set();
 for(const id of actions){
  const q=turn(spike,id);
  assert(!solved(q));
  keys.add(q.join(','));
  assert.deepEqual(turn(q,id^1),spike);
  assert.deepEqual(turn(turn(q,id),id),spike);
  assert(pieces.some((p,i)=>p.faces.some(f=>f.color&&f.v.some(v=>apply(poses[q[i]],v).some(x=>Math.abs(x)>.500001)))));
 }
 assert.equal(keys.size,8);
});
test('64 deep raw imports restore all physical marked pieces with a legal replay',()=>{
 for(let seed=800;seed<864;seed++){
  let r=seed;
  const q=scramble(155,()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296)).reduce(turn,home());
  const saved=JSON.parse(JSON.stringify(write(q)));
  assert.deepEqual(Object.keys(saved),['version','puzzle','poses']);
  assert.deepEqual(read(saved),q);
  const sequence=solve(saved);
  assert(sequence.every(id=>actions.includes(id)));
  assert(solved(sequence.reduce(turn,read(saved))));
 }
});
test('every cap is mechanically clear across a full-range random walk',async()=>{
 const {axes,depth,dot,eps}=await import('./geometry.mjs');
 const {affected}=await import('./model.mjs');
 let x=4026,q=home();
 for(const id of scramble(256,()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296))){
  for(const [a,{normal}] of axes.entries()){
   const moving=new Set(affected(q,2*a));
   for(const [i,{faces}] of pieces.entries()){
    const values=faces.flatMap(f=>f.v.map(v=>dot(normal,apply(poses[q[i]],v))-depth));
    assert(moving.has(i)?Math.min(...values)>=-eps:Math.max(...values)<=eps);
   }
  }
  q=turn(q,id);
 }
});
