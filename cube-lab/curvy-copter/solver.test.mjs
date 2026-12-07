import assert from 'node:assert/strict';
import * as c from './model.mjs';
import { applyPose as applyStraight, cubeSlots, colorsAtSlots } from '../helicopter-cube/model.mjs';
import { shapeKey } from '../helicopter-cube/shape.mjs';
import { tiles as splitTiles } from '../curvy-copter-plus/puzzle.mjs';
import { triangulate } from '../curvy-copter-plus/depth-renderer.mjs';
import { solveCurvyCopter } from './solver.mjs';

const initial = c.cubePoses();
const isHalf = ({angle}) => Math.abs(Math.cos(angle/2)) < 1e-7;
assert.equal(c.pieceCount,44); // 8 corners, 24 unsplit triangles, 12 visible rotors.
assert.equal(c.tiles.length,72);
assert.equal(c.tiles.filter(t=>t.kind==='corner').length,24);
assert.equal(c.tiles.filter(t=>t.kind==='center').length,24);
assert.equal(c.tiles.filter(t=>t.kind==='edge').length,24);
assert.equal(c.tiles.filter(t=>t.kind==='tip').length,0);
for(const tile of c.tiles){
  const normal=c.sides[tile.face].axis,plane=normal.findIndex(Boolean);
  const area=polygon=>Math.abs(polygon.reduce((sum,p,i)=>
    sum+c.dot(normal,c.cross(p,polygon[(i+1)%polygon.length])),0))/2;
  const earclip=triangulate(tile.polygon,plane);
  const triangles=Array.from({length:earclip.length/3},(_,i)=>
    earclip.slice(i*3,i*3+3).map(id=>tile.polygon[id]));
  assert.ok(Math.abs(triangles.reduce((sum,tri)=>sum+area(tri),0)-area(tile.polygon))<1e-8);
  if(tile.kind==='center'){
    const halves=splitTiles.filter(other=>['petal','tip'].includes(other.kind)&&
      other.face===tile.face&&other.neighbors.join()===tile.neighbors.join());
    assert.equal(halves.length,2);
    assert.ok(Math.abs(halves.reduce((sum,t)=>sum+area(t.polygon),0)-area(tile.polygon))<1e-8);
  }
}

// The visible rotor is part of the goal, not merely a rendering effect.
const rotorOnly={poses:initial.poses,rotors:initial.rotors.slice()};
rotorOnly.rotors[0]=3;
assert.deepEqual(colorsAtSlots(rotorOnly),colorsAtSlots(initial));
assert.equal(c.isSolved(rotorOnly),false);
assert.equal(c.isSolved(initial),true);
assert.throws(()=>solveCurvyCopter({}),/Invalid Curvy Copter snapshot/);

let jumbledCount=0;
for(const jumbled of [false,true])for(let seed=1;seed<=20;seed++){
  let x=seed;
  const random=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/2**32);
  const mixed=c.scramble(initial,20+3*seed,random,jumbled).reduce(c.move,initial);
  if(!cubeSlots(mixed))jumbledCount++;
  const snapshot=structuredClone(mixed);
  const sequence=solveCurvyCopter(snapshot);
  assert.deepEqual(snapshot,mixed);
  if(!jumbled)assert.ok(sequence.every(isHalf));
  const final=sequence.reduce(c.move,mixed);
  assert.ok(c.isSolved(final));
  assert.ok(final.rotors.every(x=>x===0));
}
assert.ok(jumbledCount>=18);
console.log('40 Curvy Copter current-state solves, including 20 jumbling attempts, verified every visible rotor.');

const known=new Set([shapeKey(initial)]), queue=[initial];
let comparisons=0;
for(const state of queue)for(const edge of c.edges.keys()){
  // optionsAt independently compares spherical geometry (with unsplit
  // centers and visible rotor intrinsics) against the straight-cut model.
  const options=c.optionsAt(state,edge);
  comparisons++;
  for(const prepared of options){
    const next=applyStraight(state,prepared),key=shapeKey(next);
    if(known.has(key))continue;
    queue.push(next);known.add(key);
  }
}
assert.equal(known.size,14098);
assert.equal(comparisons,14098*12);
console.log('168,176 curved-vs-straight cut/capture comparisons passed; all 14,098 published shape classes.');

let results=[];
globalThis.self={postMessage:data=>results.push(data)};
await import('./worker.mjs');
const mixed=c.scramble(initial,10,()=>.43).reduce(c.move,initial);
self.onmessage({data:mixed});
assert.equal(results.at(-2).fraction,1);
assert.ok(c.isSolved(results.at(-1).moves.reduce(c.move,mixed)));
results=[];
self.onmessage({data:null});
assert.match(results.at(-1).error,/Invalid Curvy Copter snapshot/);
console.log('Curvy Copter worker progress and legal replay verified.');
