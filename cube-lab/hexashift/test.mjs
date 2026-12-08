import assert from 'node:assert/strict';
import {axes,pieces,home,capture,turn,solved} from './model.mjs';
assert.equal(axes.length,4);
assert.ok(pieces.length>12);
for(const {id} of axes){
  for(const layer of [-1,1]){
    const move={axis:id,layer,steps:1},state=home();
    if(!capture(state,move))continue;
    const next=turn(state,move);
    assert.ok(next);
    assert.ok(solved(turn(next,{...move,steps:-1})));
  }
}
const {certifyLockedPhases,settled,compile,alignment,solveHexashift}=await import('./algebra.mjs');
const {options}=await import('./model.mjs');
assert.equal(pieces.length,42);
assert.equal(certifyLockedPhases(),72);
assert.ok(options(home()).every(m=>m.axis===0));
assert.equal(new Set(options(settled).map(m=>m.axis+':'+m.layer)).size,8);
assert.deepEqual(compile().map(t=>t.size),[1320,960,1320,1320]);
let largest=0;
for(let seed=1;seed<=18;seed++){
  let s=home(),rng=seed;
  const pick=n=>Math.floor((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296*n);
  for(let i=0;i<200;i++){
    const legal=options(s,true);
    s=turn(s,legal[pick(legal.length)]);
    assert.ok(s);
    assert.ok(alignment(s));
  }
  const plan=solveHexashift(JSON.parse(JSON.stringify(s)));
  assert.ok(plan.length>0);
  for(const m of plan){s=turn(s,m);assert.ok(s);}
  assert.ok(solved(s));
  largest=Math.max(largest,plan.length);
}
console.log('Hexashift: 72 universal lock witnesses, four complete ordered-triple tables, and 18 imported 200-turn replays; maximal plan '+largest+'.');
