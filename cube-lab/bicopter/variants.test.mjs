import test from 'node:test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
for(const [variant,size] of [['ban1',25],['ban2',26],['plus',29]]) {
 test(`${variant}: compiles its own swept cuts and solves fresh serialized states`,async()=>{
   const cwd=new URL('./',import.meta.url);
   const script=`
import assert from 'node:assert/strict';
globalThis.location={search:'?variant=${variant}&research=1'};
const {homePacked,scramble,turnPacked,snapshot,solvedPacked,pieces}=await import('./model.mjs');
const {solve}=await import('./solver.mjs');
assert.equal(pieces.length,${size});
let seed=754;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const n of [10,18,25,35,45]) {
 const home=homePacked();
 const state=scramble(home,n,random).reduce(turnPacked,home);
 assert.ok(!solvedPacked(state));
 assert.ok(solvedPacked(solve(JSON.parse(JSON.stringify(snapshot(state)))).reduce(turnPacked,state)));
}
   `;
   await run(process.execPath,['--input-type=module','-e',script],{cwd,timeout:30000});
 });
}
