import test from 'node:test';
import assert from 'node:assert/strict';
import { cut, maps, moves, pieces, sliceAxes, SliceKilominx, stickers } from './model.mjs';
import { pairs, solveSliceKilominx } from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
test('six middle sleeves move exactly ten corners and keep both caps fixed',()=>{
  assert.equal(sliceAxes.length,6);assert.equal(pieces.length,20);assert.equal(pairs.length,10);
  assert.ok(Math.abs(cut-.4911234731884231)<1e-10);
  for(const [id,p] of maps.entries()){
    assert.equal(p.filter((v,i)=>v!==i).length,30);
    assert.ok(p.every((v,i)=>p[p[p[p[v]]]]===i&&maps[id^1][v]===i));
    assert.equal(pieces.filter(a=>a.every(i=>p[i]===i)).length,10);
    assert.ok(pairs.every(group=>pairs.some(target=>group.every(i=>target.includes(p[i])))));
    const position=new SliceKilominx();
    assert.equal(position.turn({...moves[id],layer:'cap'}),false);
  }
});
test('144 history-free input states replay exactly, including deep fresh scrambles',()=>{
  for(let i=0;i<144;i++){
    const p=new SliceKilominx();
    apply(p,p.scramble(lcg(89272+i),[1,3,6,12,28,50,128,320,640][i%9]));
    const state=JSON.parse(JSON.stringify(p.snapshot()));
    const plan=solveSliceKilominx(state);
    assert.ok(plan.length<750);
    assert.equal(apply(new SliceKilominx(state),plan).solved,true,`seed ${i}`);
  }
});
test('a non-paired imported sticker swap is rejected',()=>{
  const state={permutation:stickers.map((_,i)=>i)};
  [state.permutation[0],state.permutation[9]]=[state.permutation[9],state.permutation[0]];
  assert.throws(()=>solveSliceKilominx(state));
});
