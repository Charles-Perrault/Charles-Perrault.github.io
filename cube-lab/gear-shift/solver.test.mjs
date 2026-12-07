import assert from 'node:assert/strict';
import * as gears from './model.mjs';
import {bankCoefficients,solveGearShift} from './solver.mjs';

const home=gears.createState();
assert.deepEqual(gears.corners.map(g=>g.teeth),[8,8,8,8,5,5,5,5]);
assert.deepEqual(gears.apply(home,gears.spinAction(null,0,1)).phases,[1,1,1,1,4,4,4,4]);
assert.deepEqual(gears.apply(gears.apply(home,gears.splitAction(null,0)),gears.spinAction(0,1,1)).phases,
  [1,1,0,0,0,0,4,4]);
assert.throws(()=>gears.apply(home,gears.spinAction(0,1,1)),/engaged/);
assert.throws(()=>gears.apply({phases:home.phases,split:0},gears.splitAction(0,1)),/Close/);
assert.throws(()=>solveGearShift({phases:[1,0,0,0,0,0,0,0],split:null}),/parity/);
assert.throws(()=>solveGearShift({phases:[0,0,0,0,0,0,0,5],split:1}),/Invalid/);
assert.deepEqual(solveGearShift(home),[]);
assert.deepEqual(solveGearShift({...home,split:2}),[gears.splitAction(2,null)]);

let all=0;
const phases=Array(8);
function exhaustive(i){
  if(i===8) {
    if((phases[0]+phases[1]+phases[2]+phases[3])%2)return;
    const [l,r,u,f]=bankCoefficients(phases);
    if((phases[0]+r+u+f)%8||(phases[1]+r)%8||(phases[2]+l+u)%8||(phases[3]+l+f)%8||
       (phases[4]-l)%5||(phases[5]-l-u-f)%5||(phases[6]-r-f)%5||(phases[7]-r-u)%5) {
      throw new Error('CRT counterexample: '+phases);
    }
    all++;return;
  }
  for(let x=0;x<gears.corners[i].teeth;x++){
    phases[i]=x;exhaustive(i+1);
  }
}
exhaustive(0);
assert.equal(all,1_280_000);
for(let i=0;i<100;i++) {
  let seed=8031+i*29;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const scramble=gears.planScramble(home,10+i,random);
  let start=scramble.reduce(gears.apply,home);
  start=gears.apply(start,gears.spinAction(null,0,i+1));
  if(i%2===0)start=gears.apply(start,gears.splitAction(null,i%3));
  const snapshot=structuredClone(start), progress=[];
  const solution=solveGearShift(snapshot,f=>progress.push(f));
  assert.deepEqual(progress,[.2,.65,1]);
  assert.deepEqual(snapshot,start);
  assert(solution.filter(cmd=>cmd.kind==='spin').length<=4);
  const end=solution.reduce(gears.apply,start);
  assert.ok(gears.isSolved(end));
  assert.deepEqual(solution.slice().reverse().map(gears.invert).reduce(gears.apply,end),start);
}
console.log('Gear Shift: CRT proved on all 1,280,000 reachable phase vectors; 100 physical state-only replays.');
