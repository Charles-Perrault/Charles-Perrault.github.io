import test from 'node:test';
import assert from 'node:assert/strict';
import {constant, numeric, mul, reciprocal, rotations, sign, transformPoint} from './field.mjs';
test('field reciprocal and exact signs stay correct below double precision',()=>{
 for(const x of [[2n,3n,1n,7n],[1n,-9n,23n,15n],[100n,0n,0n,3n],[0n,1n,0n,1n]])
  assert.deepEqual(mul(x,reciprocal(x)),constant(1));
 const tiny=[-1532088886237956070n,1000000000000000000n,0n,1n];
 assert.equal(sign(tiny),1);
 assert.equal(sign([-1532088886237956071n,...tiny.slice(1)]),-1);
});
test('all 18 orientations match the geometric angles and invert exactly',()=>{
 const start=[constant(2,3),constant(7,11)];
 for(const [i,[c,s]] of rotations.entries()){
  const angle=i*Math.PI/9;
  assert.ok(Math.abs(numeric(c)-Math.cos(angle))<1e-12);
  assert.ok(Math.abs(numeric(s)*Math.sqrt(3)-Math.sin(angle))<1e-12);
  const inverse=(18-i)%18;
  assert.deepEqual(transformPoint(transformPoint(start,i),inverse),start);
  assert.deepEqual(transformPoint(transformPoint(start,i+18),i+18),start);
 }
});
