import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bindCanvasTurns, canvasHitTest, dragDirection, projectedTurnTangent} from './canvas-turn-gesture.mjs';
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

test('direct mouse/touch gestures commit only real piece drags and preserve orbit',()=>{
  const canvas=new EventTarget();
  canvas.getBoundingClientRect=()=>({left:0,top:0});
  canvas.setPointerCapture=()=>{};
  canvas.focus=()=>{};
  const turns=[], orbits=[];
  const cancel=bindCanvasTurns(canvas,{
    direct:true,
    pick:x=>x<100 ? 0 : null,
    turn:(value,delta)=>turns.push([value,delta]),
    orbit:(dx,dy)=>orbits.push([dx,dy]),
  });
  const event=(type,x,button=0,pointerType='mouse',shiftKey=false)=>canvas.dispatchEvent(Object.assign(new Event(type),{
    pointerId:1, isPrimary:true, clientX:x, clientY:0, button,pointerType,shiftKey,
  }));
  event('pointerdown',30);
  event('pointerup',33);
  assert.deepEqual(turns,[]);
  event('pointerdown',30,0,'touch');
  event('pointermove',50,0,'touch');
  event('pointerup',50,0,'touch');
  assert.deepEqual(turns,[[0,{dx:20,dy:0}]]);
  assert.deepEqual(orbits,[]);
  event('pointerdown',111);
  event('pointermove',125);
  event('pointerup',125);
  event('pointerdown',30,2);
  event('pointermove',68,2);
  event('pointerup',68,2);
  assert.deepEqual(orbits,[[14,0],[38,0]]);
  event('pointerdown',30);
  cancel();
  event('pointerup',70);
  assert.equal(turns.length,1);
});
test('projected turn derivative follows the visible screen direction',()=>{
  assert.deepEqual(projectedTurnTangent(p=>[p[0]*100,-p[1]*100],[1,0,0],[0,0,1]),[0,-10]);
});
