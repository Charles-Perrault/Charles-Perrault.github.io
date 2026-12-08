import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, maps, moves, orbits, pieces, PentultimateMasterFused, stickers } from './model.mjs';
import { solvePentultimateMasterFused } from './solver.mjs';
const lcg=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const apply=(p,w)=>{for(const m of w)assert.equal(p.turn(m),true);return p;};
test('three fivefold cuts leave all stickers on the fused region rigid',()=>{
  assert.equal(axes.length,3);assert.equal(stickers.length,192);assert.equal(pieces.length,86);
  assert.deepEqual(orbits.map(o=>[o.length,o[0].length]),[[1,57],[16,3],[9,1],[42,1],[18,2]]);
  const fused=orbits[0][0];assert.equal(fused.length,57);
  for(const [id,p] of maps.entries()){
    assert.equal(p.filter((v,i)=>v!==i).length,80);
    assert.ok(fused.every(i=>p[i]===i));
    assert.ok(p.every((j,i)=>maps[id^1][j]===i&&p[p[p[p[j]]]]===i));
  }
  assert.equal(new PentultimateMasterFused().turn({axis:3,direction:1}),false);
});
test('96 fresh states through 480 scramble moves solve with no history',()=>{
  for(let i=0;i<96;i++){
    const p=new PentultimateMasterFused();apply(p,p.scramble(lcg(11833+i),[1,3,7,20,42,90,180,480][i%8]));
    const state=JSON.parse(JSON.stringify(p.snapshot()));
    const plan=solvePentultimateMasterFused(state);
    assert.ok(plan.length<11000);
    assert.equal(apply(new PentultimateMasterFused(state),plan).solved,true,'seed '+i);
  }
});
test('an impossible movement of fixed stickers is rejected',()=>{
 const state=new PentultimateMasterFused().snapshot();
 const [a,b]=orbits[0][0];
 [state.permutation[a],state.permutation[b]]=[state.permutation[b],state.permutation[a]];
 assert.throws(()=>solvePentultimateMasterFused(state));
});
