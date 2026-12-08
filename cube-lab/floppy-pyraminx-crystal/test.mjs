import assert from 'node:assert/strict';
import {actionMap,home,legal,moves,pieces,poseVector,solved,turn,valid} from './model.mjs';
import {prepare,solve} from './solver.mjs';
import {rotate} from '../hexashift/solid.mjs';
assert.equal(pieces.length,10);
assert.equal(moves.length,10);
assert.equal(prepare().levels.reduce((n,t)=>n*BigInt(t.paths.size),1n),3686400n);
function close(a,b){return a.every((x,i)=>Math.abs(x-b[i])<1e-8);}
for(const [m,map] of actionMap.entries())for(const source of map.keys())for(const original of pieces.keys()){
 const snapshot=home();snapshot[original]=source;snapshot[source>>1]=2*original+(source&1);
 if(!valid(snapshot))continue;
 const dest=map[source];
 for(const x of pieces[original].vertices){
  const from=poseVector(x,source,original);
  assert.ok(close(poseVector(x,dest,original),source===dest?from:rotate(from,moves[m].n,Math.PI)));
 }
}
let max=0;
for(let seed=1;seed<=32;seed++){
 let t=seed,s=home();
 for(let i=0;i<200;i++){
  t=(Math.imul(t,1664525)+1013904223)>>>0;s=turn(s,Math.floor(t/4294967296*10));
 }
 assert.ok(valid(s));
 const plan=solve(JSON.parse(JSON.stringify(s)));
 for(const m of plan){s=turn(s,m);assert.ok(s);}
 assert.ok(solved(s));
 max=Math.max(max,plan.length);
}
console.log('Floppy Pyraminx Crystal: geometry verified for all valid signed half-turns; 32 imported 200-turn replays; longest '+max+'.');
