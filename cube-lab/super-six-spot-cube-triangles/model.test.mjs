import {test} from 'node:test';
import assert from 'node:assert/strict';
import {home,actions,pieces,solved,turn,read,write,scramble,group} from './model.mjs';
import {solve} from './solver.mjs';
import {posKey} from './geometry.mjs';
test('exact shape, two-tone facelets and eight distinct and reversible outer turns',()=>{
 assert.equal(pieces.length,18);
 assert.equal(pieces.filter(p=>p.faces.some(f=>f.color)).length,6);
 assert.equal(new Set(pieces.map(p=>posKey(p.center))).size,18);
 const {actionMaps}=group();
 assert.equal(new Set(actionMaps.map(a=>a.join(','))).size,8);
 for(const id of actions){
  const q=turn(home(),id);
  assert(!solved(q));
  assert.deepEqual(turn(q,id^1),home());
  assert.deepEqual(turn(turn(q,id),id),home());
 }
});
test('64 deep raw imports verify the real marked-face goal and legal replay',()=>{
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
