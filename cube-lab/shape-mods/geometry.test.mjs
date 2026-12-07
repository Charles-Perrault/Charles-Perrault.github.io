import assert from 'node:assert/strict';
import test from 'node:test';
import { BarrelState } from '../barrel/model.mjs';
import { add, dot, rotateOn, shapePieces } from './geometry.mjs';
import { posePieces } from './pose.mjs';

const plain = [0,1,2].flatMap(i=>[-1,1].map(sign=>({normal:[0,1,2].map(j=>i===j?sign:0),offset:1,color:'#fff'})));
test('solid shell produces 27 pieces and a fully covered cube',()=>{
  const pieces=shapePieces({shell:plain});
  assert.equal(pieces.length,27);
  assert.equal(pieces.flatMap(x=>x.faces.filter(f=>f.color)).length,54);
  assert.ok(pieces.every(x=>x.faces.length===6));
});
test('parking the outer slices restores exact shell planes',()=>{
  const shell=plain.map(p=>({...p,normal:rotateOn(rotateOn(p.normal,0,.10),2,.19)}));
  const parked={axis:1,radians:[-.44,0,.44]};
  const source=shapePieces({shell,parked});
  const placed=posePieces(new BarrelState(),source,parked);
  for(const piece of placed) for(const face of piece.faces.filter(f=>f.color)) {
    const matching=shell.find(s=>dot(s.normal,face.normal)>.99999999);
    assert.ok(matching);
    for(const p of face.points) assert.ok(Math.abs(dot(matching.normal,p)-1)<1e-8);
  }
});
test('pose follows the exact arbitrary 3×3 piece state and its inverse',()=>{
  const model=new BarrelState(), source=shapePieces({shell:plain});
  const plan=model.scramble(Math.random,120);
  for(const move of plan) assert.equal(model.turn(move),true);
  assert.equal(posePieces(model,source).length,27);
  for(const move of plan.slice().reverse()) assert.equal(model.turn({...move,direction:-move.direction}),true);
  assert.deepEqual(posePieces(model,source),posePieces(new BarrelState(),source));
});
