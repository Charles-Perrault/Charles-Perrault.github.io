import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actions,axes,affected,group,home,labeledSolved,pieces,poses,read,scramble,solved,turn,write} from './model.mjs';
import {solve} from './solver.mjs';
test('archived Redi Plus mixes 8 corner thirds and 6 face quarters with centers fixed',()=>{
  assert.equal(pieces.length,68);
  assert.equal(poses.length,24);
  assert.equal(actions.length,14);
  for(const [i,{axis,layer}] of actions.entries()){
    const id=2*i,h=home(),order=axes[axis].order;
    assert.notEqual(layer,1);
    assert.equal(affected(h,id).length,order===3?13:8);
    assert.deepEqual(Array(order).fill(id).reduce(turn,h),h);
    assert.deepEqual([id,id^1].reduce(turn,h),h);
    assert.equal(solved(turn(h,id)),order===4);
    assert.ok(!labeledSolved(turn(h,id)));
  }
});
test('the piece permutations reproduce every direct legal action',()=>{
  const {base,actionMaps,pointers}=group();
  assert.equal(base.length,96);
  for(const [id,map] of actionMaps.entries()){
    assert.equal(new Set(map).size,map.length);
    assert.deepEqual(Array.from(map),pointers(turn(home(),2*id)));
  }
});
test('one corner turn is reversed and already color-solved face rotations need no solve',()=>{
  for(let id=0;id<28;id++){
    const q=turn(home(),id), answer=solve(q);
    assert.equal(answer.length,id<16?1:0);
    assert.ok(solved(answer.reduce(turn,q)));
  }
});
test('constructive solver restores mixed fresh imports including deep states',()=>{
  let seed=874179;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const n of [3,6,8,16,28,38,50,80,100,1000,10_000]){
    const word=scramble(n,rand);
    const state=read(JSON.parse(JSON.stringify(write(word.reduce(turn,home())))));
    const q=solve(state);
    assert.ok(q.every(id=>Number.isInteger(id)&&id>=0&&id<28));
    assert.ok(solved(q.reduce(turn,state)));
  }
});
test('rejects unrelated files and out-of-range rotations',()=>{
  assert.throws(()=>read({...write(home()),puzzle:'redi'}),/state/);
  const off=home();off[2]=100;
  assert.throws(()=>read(write(off)),/state/);
});
