import assert from 'node:assert/strict';
import {test} from 'node:test';
import {canvasHitTest, dragDirection} from './canvas-turn-gesture.mjs';
test('screen hit resolves depth and excludes background',()=>{
  const pick=canvasHitTest(200,100);
  const square=z=>[[-z/2,-z/2,0,z],[z/2,-z/2,0,z],[z/2,z/2,0,z],[-z/2,z/2,0,z]];
  pick.add(square(5),'far');
  pick.add(square(3),'near',[0,1,2,0,2,3]);
  pick.add(square(9),'farther');
  assert.equal(pick.hit(100,50),'near');
  assert.equal(pick.hit(5,5),undefined);
});
test('opposite projected tangent drag gives inverse direction',()=>{
  assert.equal(dragDirection({dx:3,dy:40},[0,20]),1);
  assert.equal(dragDirection({dx:-3,dy:-40},[0,20]),-1);
  assert.equal(dragDirection({dx:30,dy:5}),1);
});
