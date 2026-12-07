import assert from 'node:assert/strict';
import { MixupCube, basis, pieces, slots, slab, identity, poseVector, selected, moveAngle, rotateMixupVector, mixupMoves, moveId } from './model.mjs';
import { mixupMacroCounts, solveMixup } from './solver.mjs';

const near=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<1e-7);
const checkReplay=model=>{
  const snapshot=JSON.parse(JSON.stringify(model.snapshot()));
  assert.deepEqual(Object.keys(snapshot).sort(),['permutation','twists']);
  const ans=solveMixup(snapshot);
  const replay=new MixupCube(snapshot);
  for(const move of ans)assert(replay.turn(move));
  assert(replay.solved);
  return ans.length;
};
assert.deepEqual(mixupMacroCounts(),[1632,306]);
assert.equal(checkReplay(new MixupCube()),0);
for(const m of mixupMoves){
  const p=new MixupCube(), angle=moveAngle(m), old=p.faces;
  p.turn(m);
  const after=p.faces;
  for(const sticker of old){
    const r=x=>selected(sticker.slot,m)?rotateMixupVector(x,m.axis,angle):x;
    assert(after.some(s=>s.face===sticker.face&&near(s.anchor,r(sticker.anchor))&&near(s.normal,r(sticker.normal))&&
      sticker.vertices.every(x=>s.vertices.some(y=>near(r(x),y)))));
  }
  assert(p.turn({...m,direction:-m.direction}));
  assert(p.solved);
  for(let i=0;i<(m.layer===0?8:4);i++)assert(p.turn(m));
  assert(p.solved);
}
// Every possible orientation and slot assignment stays on its own side
// of each slice plane, regardless of corner/edge/center arrangement.
for(const [home,tiles] of pieces.entries())for(const [slot,position] of slots.entries()){
  if((slot<8)!==(home<8))continue;
  for(let o=0;o<basis[slot].count;o++)for(const tile of tiles)for(const vertex of tile.vertices){
    const world=poseVector(vertex,home,slot,o);
    for(const [axis,level] of position.entries()){
      assert(level?level*world[axis]>=slab-1e-7:Math.abs(world[axis])<=slab+1e-7);
    }
  }
}

const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const ms=[];
for(const length of [1,7,20,42,80,150])for(const seed of [3,18,154,4354,14447,199812]){
  const p=new MixupCube();let seenOdd=false;
  for(const m of p.scramble(random(seed),length)){
    assert(p.turn(m));seenOdd ||= m.layer===0;
  }
  if(length>=20)assert(seenOdd);
  ms.push(checkReplay(p));
}
const odd=new MixupCube();
for(const id of [2,16,0])assert(odd.turn(mixupMoves[id]));
assert(odd.permutation.slice(8,14).some(i=>i>=14));
ms.push(checkReplay(odd));
const orientation=new MixupCube({permutation:identity,twists:identity.map((_,i)=>i===8?3:i===14?1:0)});
ms.push(checkReplay(orientation));
assert.equal(moveId({axis:0,layer:0,direction:-1}),2);
console.log('Mixup Cube: exact 18-generator geometry, all legal slot/pose bounds, 38 history-free replays; maximum',Math.max(...ms),'turns.');
