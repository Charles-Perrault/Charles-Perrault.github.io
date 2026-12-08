import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actions,axes,affected,group,home,pieces,poses,read,scramble,solved,turn,write} from './model.mjs';
import {solve} from './solver.mjs';
test('four diagonal axes each expose two tip and two inner layers',()=>{
  assert.equal(axes.length,4);
  assert.equal(pieces.length,44);
  assert.equal(poses.length,12);
  assert.equal(actions.length,16);
  const initial=home();
  for(const [i,{axis,layer}] of actions.entries()){
    const id=2*i;
    assert.notEqual(layer,2);assert.ok(axis>=0&&axis<4);
    assert.equal(affected(initial,id).length,layer===0||layer===4?4:6);
    assert.deepEqual([id,id,id].reduce(turn,initial),initial);
    assert.deepEqual([id,id^1].reduce(turn,initial),initial);
  }
});
test('the oriented-slot action is exact for every generator and each assigned permutation is bijective',()=>{
  const {base,actionMaps,pointers}=group();
  assert.equal(actionMaps[0].length,456);
  for(const [i,map] of actionMaps.entries()){
    assert.equal(new Set(map).size,map.length);
    assert.equal(map.every((j,k)=>map[map[j]]===k),true);
    assert.deepEqual(base.map(x=>map[x]),pointers(turn(home(),2*i)));
  }
});
test('constructive solver restores fresh imports at several scramble lengths',()=>{
  let seed=982963;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  let longest=0;
  for(const n of [1,2,3,10,20,28,35,50,60,74,85,100,250,500,1000,10_000]){
    const state=read(JSON.parse(JSON.stringify(write(scramble(n,random).reduce(turn,home())))));
    const solution=solve(state);
    longest=Math.max(longest,solution.length);
    assert.ok(solved(solution.reduce(turn,state)));
  }
  assert.ok(longest>50);
});
test('malformed and physical-overlap imports are rejected',()=>{
  const data=write(home());
  assert.throws(()=>read({...data,puzzle:'shell-cube'}),/state/);
  const bad=data.poses.slice();bad[0]=999;assert.throws(()=>read(write(bad)),/state/);
  const rotated=turn(home(),0);
  let overlaps=0;
  for(const piece of affected(home(),0)){
    const off=rotated.slice();off[piece]=0;
    try {read(write(off));}catch(error){assert.match(error.message,/overlap/);overlaps++;}
  }
  assert.equal(overlaps,3);
});
