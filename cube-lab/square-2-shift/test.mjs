import assert from 'node:assert/strict';
import {asSquare2,capture,certify,home,launch,options,phase,pieces,solved,turn} from './model.mjs';
import {solveShift} from './solver.mjs';
import {Square1} from '../square-1/puzzle.mjs';
assert.ok(certify());
assert.equal(pieces.length,26);
assert.equal(phase(launch()),3);
assert.equal(capture(launch(),{axis:0}),null);
assert.equal(capture(launch(),{axis:1}),null);
assert.equal(solved(solveShift(launch()).reduce(turn,launch())),true);
const square=new Square1(true);
let state=home();
for(const m of [{axis:0,steps:5},{axis:2,steps:2},{axis:1,steps:-3},{axis:2,steps:2}]){
  state=turn(state,m);assert.ok(state);
  if(m.axis===2) square.slash();
  else square.turn(m.axis===0?m.steps:0,m.axis===1?-m.steps:0);
  assert.deepEqual(asSquare2(state),{top:square.top,bottom:square.bottom,flipped:square.flipped});
}
let longest=0;
for(let seed=1;seed<=24;seed++){
  let s=launch(),t=seed;
  const rand=n=>Math.floor((t=(Math.imul(1664525,t)+1013904223)>>>0)/4294967296*n);
  for(let i=0;i<125;i++){
    const m=options(s,true);s=turn(s,m[rand(m.length)]);
    assert.ok(s);
    if(phase(s)%2)assert.ok(options(s).every(m=>m.axis===2));
  }
  const plan=solveShift(JSON.parse(JSON.stringify(s)));
  for(const m of plan){s=turn(s,m);assert.ok(s);}
  assert.ok(solved(s));
  longest=Math.max(longest,plan.length);
}
console.log('Square-2 Shift: 26 solids, actual quarter-slice lock witness, ordinary Square-2 homomorphism and 24 fully replayed 125-turn imports; longest '+longest);
