import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cross, dot, rotateOn, shapePieces} from './geometry.mjs';
import {ghostAxis, ghostIncrement, ghostRest, ghostGeometry, ghostLegalMove, ghostApply, ghostAlign} from './ghost.mjs';

const aligned = [0,0,0];
const poses = [-1,0,1].flatMap(a => [-1,0,1].filter(b=>a<=b).flatMap(b => [-1,0,1].filter(c=>b<=c)
  .map(c=>[a,b,c].map(n=>n*ghostIncrement))));
const inverse = move => move.offset ? {...move,angle:-move.angle} : {...move,direction:-move.direction};
const rel = (expected, actual) => Math.abs(expected-actual)<1e-7;
const volume = faces => Math.abs(faces.reduce((acc,{points}) => {
  const a = points[0];
  for (let k=1; k+1<points.length; k++) acc += dot(a,cross(points[k],points[k+1]))/6;
  return acc;
},0));

test('every detected Ghost staircase pose can be restored without cube moves',()=>{
  assert.equal(poses.length,10);
  assert.equal(ghostAlign(ghostRest,aligned).length,2);
  assert.equal(ghostAlign(aligned,ghostRest).length,2);
  for(const start of poses) for(const target of poses) {
    let current=start;
    const plan=ghostAlign(start,target);
    assert.equal(plan.length, start.filter((a,i)=>a!==target[i]).length);
    for(const move of plan){
      assert.equal(move.axis,ghostAxis);
      assert.ok(move.offset);
      const outcome=ghostApply(current,move);
      assert.equal(outcome.cubical,null);
      current=outcome.offsets;
    }
    assert.deepEqual(current,target);
    for(const move of plan.reverse()) current=ghostApply(current,inverse(move)).offsets;
    assert.deepEqual(current,start);
  }
});

test('the Ghost blocks orthogonal moves while staggered without changing a piece',()=>{
  for(const offsets of poses) for(const axis of [0,1,2]) for(const layer of [0,1,2]) for(const direction of [-1,1]){
    const move={axis,layer,direction};
    const allowed=axis===ghostAxis || offsets.every(angle=>angle===offsets[0]);
    assert.equal(ghostLegalMove(offsets,move),allowed);
    if(allowed) assert.deepEqual(ghostApply(offsets,move),{offsets,cubical:move});
    else assert.equal(ghostApply(offsets,move),null);
  }
  assert.equal(ghostLegalMove(ghostRest,{axis:ghostAxis,layer:0,offset:true,angle:-28}),false);
  assert.equal(ghostLegalMove(ghostRest,{axis:ghostAxis,layer:0,offset:true,angle:7}),false);
  assert.throws(()=>ghostAlign([28,0,-28]),/Invalid Ghost Cube/);
});

test('all 26 exterior pieces tile an actual cube only when the slabs are parked',()=>{
  const {shell, parked}=ghostGeometry;
  const pieces=shapePieces(ghostGeometry,0);
  let sum=0, visible=0, protrudes=false;
  for(const {cell,faces} of pieces){
    const angle=parked.radians[cell[parked.axis]];
    sum+=volume(faces);
    if(faces.some(f=>f.color)) visible++;
    for(const face of faces) for(const point of face.points){
      const completed=rotateOn(point,parked.axis,angle);
      assert.ok(shell.every(({normal,offset})=>dot(normal,completed)<=offset+1e-7));
      if(face.color) assert.ok(shell.some(({normal,offset})=>rel(dot(normal,completed),offset)));
      protrudes ||= shell.some(({normal,offset})=>dot(normal,point)>offset+1e-4);
    }
  }
  assert.equal(pieces.length,27);
  assert.equal(visible,26);
  assert.ok(rel(sum,8),`Solid volumes sum to ${sum} instead of cube volume 8`);
  assert.equal(protrudes,true);
  for(let a=0;a<3;a++) {
    assert.ok(rel(Math.hypot(...shell[2*a].normal),1));
    assert.ok(rel(shell[2*a].offset+shell[2*a+1].offset,2));
    for(let b=a+1;b<3;b++) assert.ok(rel(dot(shell[2*a].normal,shell[2*b].normal),0));
  }
});
