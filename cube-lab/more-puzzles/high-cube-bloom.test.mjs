import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highCube } from './high-cube.mjs';
import { drawBloom, facetLayout, facetSampleAxes, facetSticker, pickFacet } from './high-cube-bloom.mjs';

const options = {yaw:.7, pitch:.5, zoom:1, spread:.82, focus:-1, plane:6, tilt:0};
const names = ['X','Y','Z','W','V','U','T','S','R','Q'];
const colors = Array.from({length:20},(_,i)=>String(i));
function record() {
  const fills=[], labels=[];
  const ctx={
    scale(){}, fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){},
    fill(){ fills.push(this.fillStyle); }, stroke(){}, strokeText(){}, fillText(s){ labels.push(s); },
  };
  return { canvas:{clientWidth:400,clientHeight:550,getContext:()=>ctx}, fills, labels };
}

test('7D–10D add two real opposite facets per dimension', () => {
  for (let d=7;d<=10;d++) {
    const open=facetLayout(d,1), closed=facetLayout(d,0);
    assert.equal(open.length,2*d);
    assert.equal(new Set(open.map(v=>v.center.map(n=>n.toFixed(8)).join(','))).size,2*d);
    for (let a=0;a<d;a++) {
      assert.ok(open[2*a].center.every((v,i)=>Math.abs(v+open[2*a+1].center[i])<1e-10));
      assert.ok(Math.hypot(...open[2*a].center)>Math.hypot(...closed[2*a].center));
    }
  }
  assert.notDeepEqual(facetLayout(7,1,6,.4)[12].center,facetLayout(7,1,6,0)[12].center);
});

test('canvas draws all 14 facets; a seventh-axis turn changes visible sticker fills', () => {
  globalThis.window={devicePixelRatio:1};
  const cube=highCube(2,7), before=record();
  const hits=drawBloom(before.canvas,cube,names,colors,options);
  assert.equal(hits.length,14);
  assert.ok(before.labels.includes('+T') && before.labels.includes('−T'));
  assert.ok(facetSampleAxes(7,0).includes(6));
  assert.equal(facetSticker(cube,12,[0,0,0]),12);
  // Rotate X into the seventh axis in an outer Y layer.
  const move=cube.moves.find(m=>m.a===0 && m.b===6 && m.c===1 && m.layer===1);
  assert.ok(move);
  cube.turn(move,1);
  const after=record();
  drawBloom(after.canvas,cube,names,colors,options);
  assert.notDeepEqual(after.fills,before.fills);
  cube.turn(move,-1);
  const restored=record();
  drawBloom(restored.canvas,cube,names,colors,options);
  assert.deepEqual(restored.fills,before.fills);
  assert.equal(pickFacet(hits,-100,-100),-1);
  const front=hits.at(-1), face=front.polygons[0];
  const center=[0,1].map(axis=>face.reduce((sum,p)=>sum+p[axis],0)/face.length);
  assert.equal(pickFacet(hits,...center),front.cell);
});
