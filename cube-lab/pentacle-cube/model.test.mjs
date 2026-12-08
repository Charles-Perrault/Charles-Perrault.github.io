import assert from 'node:assert/strict';
import test from 'node:test';
import { apply, diskPolygons, discMove, layerMove, home, reverse, alignFor, unlocked, solved, scramble, slots, turn } from './model.mjs';
import { buildCycleCatalog, orbits, solve, validate } from './solver.mjs';

const json=s=>JSON.stringify(Object.fromEntries(Object.entries(s).map(([k,v])=>[k,[...v]])));
const seeded=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
test('disc masks and exact detents; layer locks and reversibility on all faces',()=>{
  assert.equal(slots,11);
  assert.deepEqual(diskPolygons.map(p=>p.length),[11,11,11,11]);
  for(let f=0;f<6;f++){
    const s=home(), revol=Array.from({length:20},()=>discMove(f,1));
    assert.deepEqual(apply(s,revol),s);
    assert.equal(unlocked(s,f),false);
    assert.throws(()=>turn(s,layerMove(f)));
    const alignment=alignFor(s,f);
    const aligned=apply(s,alignment);
    assert(unlocked(aligned,f));
    const after=turn(aligned,layerMove(f));
    assert(unlocked(after,f)); assert.notDeepEqual(after.disks,aligned.disks);assert.notDeepEqual(after.core,aligned.core);
    assert.deepEqual(apply(after,reverse([...alignment,layerMove(f)])),s);
    assert.deepEqual(apply(aligned,Array.from({length:4},()=>layerMove(f))),aligned);
  }
});
test('pure cycle catalog covers both full ordered triple spaces',()=>{
  assert.deepEqual(orbits.map(o=>o.length),[30,30]);
  assert.deepEqual(buildCycleCatalog().map(c=>c.count),[24360,24360]);
});
test('impossible single edge flip is rejected',()=>{
  const s=home();
  [s.core[7],s.core[19]]=[s.core[19],s.core[7]];
  assert.throws(()=>validate(s),/cannot be reached/);
});
test('solves and legally replays fresh history-free imported states',()=>{
  assert.deepEqual(solve(json(home())),[]);
  const discOnly=turn(home(),discMove(2,1));
  assert(solved(apply(discOnly,solve(json(discOnly)))));
  for(const seed of [2026,533,1208,841,260,1291]){
    const s=apply(home(),scramble(home(),18,seeded(seed)));
    assert(!solved(s));
    const parsed=validate(json(s)), ms=Date.now(), plan=solve(json(s));
    assert(solved(apply(parsed,plan))); assert(plan.length>0);
    console.log('seed %d: %d detents and layer turns in %dms',seed,plan.length,Date.now()-ms);
  }
});
