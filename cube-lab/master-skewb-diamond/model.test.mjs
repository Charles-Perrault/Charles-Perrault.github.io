import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actions,build,scramble} from './model.mjs';
import {solve} from './solver.mjs';
for(const voided of [false,true]){
  const m=build(voided);
  test(m.puzzle+' has the archived faces, center holes where appropriate, and both kinds of layer',()=>{
    assert.equal(m.pieces.length,voided?42:50);
    assert.equal(actions.length,12);
    const h=m.home(), counts=actions.map((_,i)=>m.affected(h,2*i).length);
    assert.deepEqual(counts,Array.from({length:4},()=>[voided?15:19,12,voided?15:19]).flat());
    for(let i=0;i<24;i++){
      assert.deepEqual([i,i,i].reduce(m.turn,h),h);
      assert.deepEqual([i,i^1].reduce(m.turn,h),h);
    }
    const g=m.group();
    assert.equal(g.base.length,voided?72:80);
    for(const [i,map] of g.actionMaps.entries()){
      assert.equal(new Set(map).size,map.length);
      assert.ok(map.every((v,j)=>map[map[v]]===j));
      assert.deepEqual(g.pointers(m.turn(h,2*i)),Array.from(map));
    }
    assert.throws(()=>m.read(build(!voided).write(build(!voided).home())),/variant/);
  });
  test(m.puzzle+' constructive solver restores independent history-free states with face and middle turns',()=>{
    let seed=voided?487075:874179;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    let maximum=0;
    for(const n of [1,3,8,16,28,38,50,80,100,1000,10_000]){
      const state=scramble(n,rand).reduce(m.turn,m.home());
      const snapshot=JSON.parse(JSON.stringify(m.write(state)));
      assert.deepEqual(Object.keys(snapshot),['puzzle','version','poses']);
      const q=solve(snapshot);
      assert.ok(q.every(id=>Number.isInteger(id)&&id>=0&&id<24));
      assert.ok(m.solved(q.reduce(m.turn,state)));
      maximum=Math.max(maximum,q.length);
    }
    assert.ok(maximum<3500);
  });
}
