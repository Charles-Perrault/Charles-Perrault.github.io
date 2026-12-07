import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cells,home,keyOf,moves,solved,stickerColor,turn} from './model.mjs';
import {chooseScramble,solveFloppy} from './solver.mjs';

test('all 192 real positions replay optimally; exact distance histogram matches the published census', () => {
  const positions=[home], distances=new Map([[keyOf(home),0]]);
  for(let i=0;i<positions.length;i++)for(const move of [0,1,2,3]){
    const next=turn(positions[i],move), key=keyOf(next);
    if(distances.has(key))continue;
    distances.set(key,distances.get(keyOf(positions[i]))+1);positions.push(next);
  }
  const histogram=Array(9).fill(0);
  for(const state of positions){
    const plan=solveFloppy(structuredClone(state));
    assert.equal(plan.length,distances.get(keyOf(state)));
    assert.deepEqual(plan.reduce(turn,state),home);
    histogram[plan.length]++;
  }
  // Independent census: https://www.jaapsch.net/puzzles/floppy.htm
  assert.deepEqual(histogram,[1,4,10,24,53,64,31,4,1]);
  assert.equal(solveFloppy({corners:[0,1,2,3],edgeFlips:15}).length,8);
  assert.throws(()=>solveFloppy({corners:[0,1,2,3],edgeFlips:1}),/parity/);
});

test('a physical side flip transports every exposed sticker and is its own inverse',()=>{
  const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const flip=(v,axis)=>v.map((a,i)=>i===axis?a:-a);
  let state=home;
  for(const id of [0,1,3,2,1,0,3,2,0,2,3]){
    const {axis,sign}=moves[id], next=turn(state,id);
    assert.deepEqual(turn(next,id),state);
    for(const cell of cells)for(const n of normals){
      const moving=cell[axis]===sign;
      assert.equal(stickerColor(state,cell,n),
        stickerColor(next,moving?flip(cell,axis):cell,moving?flip(n,axis):n));
    }
    state=next;
  }
  assert.throws(()=>turn(home,4),/half turns/);
});

test('uniform scramble selection covers all 191 non-solved states without move history',()=>{
  const selected = new Set();
  for(let i=0;i<191;i++){
    const word=chooseScramble(()=>(i+.5)/191), snapshot=word.reduce(turn,home);
    assert.equal(solved(snapshot),false);
    assert.equal(solved(solveFloppy(snapshot).reduce(turn,snapshot)),true);
    selected.add(keyOf(snapshot));
  }
  assert.equal(selected.size,191);
});
