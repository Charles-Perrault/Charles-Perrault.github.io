import test from 'node:test';
import assert from 'node:assert/strict';
import {axes,pieces,moves,layer,solved,isSolved,scramble,turn,inverse,stateKey,faces,fromState} from './model.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('58-piece inventory and physical detents',()=>{
  assert.equal(axes.length,14);
  assert.deepEqual([1,2,3].map(n=>pieces.filter(p=>p.colored.length===n).length),[6,36,16]);
  assert.deepEqual(axes.map((_,i)=>layer(solved,i).length),[21,21,21,21,21,21,4,4,4,4,4,4,4,4]);
  for(const move of moves){
    const period=move.axis<6?4:6;
    let state=solved;
    for(let i=1;i<period;i++){
      state=turn(state,move);assert.ok(state);assert.ok(!isSolved(state));
    }
    assert.equal(stateKey(turn(state,move)),stateKey(solved));
  }
});

test('corner cap makes non-box geometry and all exposed faces remain rigid under animation',()=>{
  const cap=moves[12], shifted=turn(solved,cap);
  const max=Math.max(...faces(shifted).flatMap(f=>f.vertices.flatMap(v=>v.map(Math.abs))));
  assert.ok(max>1.1);
  for(const fraction of [.1,.5,1]){
    const preview=faces(solved,cap,fraction);
    for(const {normal,vertices} of preview)assert.ok(normal.every(Number.isFinite)&&vertices.length>=3);
  }
  assert.equal(stateKey(turn(shifted,inverse(cap))),stateKey(solved));
});

test('seeded detent walks and strict snapshot shape',()=>{
  for(let seed=0;seed<24;seed++){
    const word=scramble(solved,90,rng(seed)), shifted=word.reduce(turn,solved);
    assert.equal(word.length,90);
    assert.ok(!isSolved(shifted));
    const copy=fromState(JSON.parse(JSON.stringify(shifted)));
    assert.equal(stateKey(copy),stateKey(shifted));
    const undo=word.slice().reverse().map(inverse).reduce(turn,copy);
    assert.equal(stateKey(undo),stateKey(solved));
  }
  const wrong=JSON.parse(JSON.stringify(solved));
  wrong.poses[0][0][0]=2;
  assert.throws(()=>fromState(wrong),RangeError);
});
