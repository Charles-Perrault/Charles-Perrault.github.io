import assert from 'node:assert/strict';
import {capture,home,moves,options,pieces,solved,turn} from './model.mjs';
import {compile,solve} from './solver.mjs';
assert.equal(pieces.length,11);
assert.equal(moves.length,15);
assert.equal(compile().rigid.length,171);
assert.equal(compile().groupOrder,10969567664799744000n);
let max=0;
for(let seed=1;seed<=24;seed++){
 let t=seed,s=home();
 for(let i=0;i<180;i++){
  assert.equal(options(s).length,15);
  t=(Math.imul(t,1664525)+1013904223)>>>0;s=turn(s,Math.floor(t/4294967296*15));
 }
 const plan=solve(JSON.parse(JSON.stringify(s)));
 for(const m of plan){assert.ok(capture(s,m));s=turn(s,m);}
 assert.ok(solved(s));
 max=Math.max(max,plan.length);
}
console.log('Floppy Pentagonal Super: exact closure of all 171 addresses; 24 imported 180-turn legal replays, longest '+max+'.');
