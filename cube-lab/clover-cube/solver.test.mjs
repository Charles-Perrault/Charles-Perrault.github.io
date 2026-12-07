import assert from 'node:assert/strict';
import * as clover from './model.mjs';
import {applyPose, edgeCut as helicopterCut, jumbleAngle, stops} from '../helicopter-cube/model.mjs';
import {optionsAt as curvyOptions} from '../curvy-copter/model.mjs';
import {shapeKey} from '../helicopter-cube/shape.mjs';
import {triangulate} from '../curvy-copter-plus/depth-renderer.mjs';
import {solveCloverCube,solveExactClover} from './solver.mjs';

const home=clover.cubePoses();
const half=({angle})=>Math.abs(Math.cos(angle/2))<1e-7;
const keyOf=({edge,angle})=>[edge,Math.round(angle*1e8)].join(':');
assert.equal(clover.pieceCount,44);
assert.equal(clover.parts.filter(({kind})=>kind==='corner').length,8);
assert.equal(clover.interiorTiles.length,24);
assert.equal(clover.tiles.filter(({kind})=>kind==='center').length,24);
assert.equal(clover.tiles.filter(({kind})=>kind==='edge').length,24);
assert.equal(clover.tiles.length,48);
assert.throws(()=>solveCloverCube(null),/Invalid 4-Leaf/);
assert.throws(()=>clover.move(home,{edge:0,angle:Math.PI/2}),/Blocked/);

for(const [face,{axis:normal}] of clover.sides.entries()){
  const axis=normal.findIndex(Boolean);
  const area=polygon=>Math.abs(polygon.reduce((sum,p,i)=>
    sum+clover.dot(normal,clover.cross(p,polygon[(i+1)%polygon.length])),0))/2;
  let covered=0;
  for(const {polygon} of clover.tiles.filter(t=>t.face===face)){
    const indices=triangulate(polygon,axis), baseArea=area(polygon);
    let clipped=0;
    for(let i=0;i<indices.length;i+=3)clipped+=area(indices.slice(i,i+3).map(index=>polygon[index]));
    assert.ok(baseArea>.01);
    assert.ok(Math.abs(clipped-baseArea)<1e-8);
    covered+=baseArea;
  }
  // Complementary clipped circular arcs tile a complete square.
  // Leaf and wedge symmetry gives the same area on all six faces.
  assert.ok(Math.abs(covered-4)<1e-8);
}
const geometrySnapshot=s=>s.poses.map(pose=>pose.flat().map(x=>Math.round(x*1e7)||0));
for(const edge of clover.edges.keys()){
  const actual=clover.cloverCut(home,edge);
  assert.deepEqual(actual.slice(0,-1),helicopterCut(home,edge));
  for(const turn of clover.optionsAt(home,edge)){
    const moved=clover.move(home,turn);
    const restored=clover.move(moved,{edge,angle:-turn.angle});
    assert.deepEqual(geometrySnapshot(restored),geometrySnapshot(home));
    assert.deepEqual(restored.rotors,home.rotors);
  }
}
// A verified mechanic difference: deeper cut clearance permits UB with
// the neighboring UF rotor stopped at ~70.53°. Original Curvy blocks UB.
const off=clover.move(home,{edge:0,angle:jumbleAngle});
assert.equal(clover.edges[0].name,'UF');
assert.equal(clover.edges[1].name,'UB');
assert.equal(curvyOptions(off,1).length,0);
assert.equal(clover.optionsAt(off,1).length,5);
const special=clover.move(off,{edge:1,angle:stops[2]});
assert.equal(clover.cubeSlots(special),null);
assert.ok(clover.isSolved(solveExactClover(special).reduce(clover.move,special)));
assert.equal(clover.isSolved(solveCloverCube(structuredClone(special)).reduce(clover.move,special)),true);

// Every exposed turn in these reachable shape classes is reversible and
// captures the exact same physical pieces when reversed.
const shapes=new Set([shapeKey(home)]),queue=[{state:home,depth:0}];
let edges=0,extra=0;
for(const {state,depth} of queue){
  if(depth===4)break;
  for(const edge of clover.edges.keys()){
    const commands=clover.optionsAt(state,edge);
    if(commands.length&&!helicopterCut(state,edge))extra++;
    for(const turn of commands){
      const next=applyPose(state,turn), inverse=clover.optionsAt(next,edge).find(option=>keyOf(option)===keyOf({edge,angle:-turn.angle}) ||
        (half(option)&&half(turn)));
      assert.ok(inverse);
      assert.deepEqual(inverse.physicalCapture,turn.physicalCapture);
      const reverted=applyPose(next,inverse);
      assert.deepEqual(geometrySnapshot(reverted),geometrySnapshot(state));
      assert.deepEqual(reverted.rotors,state.rotors);
      edges++;
      const key=shapeKey(next);
      if(!shapes.has(key)){shapes.add(key);queue.push({state:next,depth:depth+1});}
    }
  }
}
assert.ok(edges>100);
assert.ok(extra>1);

let mixedCount=0;
for(const [jumbling,count] of [[false,20],[true,50]])for(let n=1;n<=count;n++){
  let seed=10+n*1397;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const state=clover.scramble(home,20+4*n,rng,jumbling).reduce(clover.move,home);
  const snapshot=structuredClone(state), done=[];
  if(!clover.cubeSlots(state))mixedCount++;
  const solution=solveCloverCube(snapshot,(_,fraction)=>{if(Number.isFinite(fraction))done.push(fraction);});
  if(!jumbling)assert.ok(solution.every(half));
  assert.deepEqual(snapshot,state);
  assert.equal(done.at(-1),1);
  assert.deepEqual([...done].sort((a,b)=>a-b),done);
  assert.ok(clover.isSolved(solution.reduce(clover.move,state)));
}
assert.ok(mixedCount>=40);
const workerMessages=[];
globalThis.self={postMessage:data=>workerMessages.push(data)};
await import('./worker.mjs');
self.onmessage({data:structuredClone(special)});
assert.equal(workerMessages.at(-2).fraction,1);
assert.ok(clover.isSolved(workerMessages.at(-1).moves.reduce(clover.move,special)));
console.log(`4-Leaf Clover: 70 snapshot-only solves, ${edges} exact geometric inverse checks, ${extra} extra cuts vs Helicopter, verified worker progress.`);
