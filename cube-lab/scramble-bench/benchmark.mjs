import assert from 'node:assert/strict';
import { Octahedron, scrambleMoves as fto } from '../fto/puzzle.mjs';
import { Pyraminx, scrambleMoves as pyr } from '../pyraminx/puzzle.mjs';
import { LayeredMinx, layeredScramble as minx } from '../megaminx/layered-minx.mjs';
import { Megaminx, scramble as baseMinx } from '../megaminx/puzzle.mjs';
import { basis, turn as clockTurn, scramble as clock, solve as clockSolve, isSolved, genericTurn, solveLargeClock, turnRectangles } from '../clock/puzzle.mjs';

const rng = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32);
const q = (xs,p) => xs.slice().sort((a,b)=>a-b)[Math.floor((xs.length-1)*p)];
const pct = x => Number((100*x).toFixed(1));
const seedOffset = Number(process.argv[2] ?? 0);
const whole = [3,5,7,11,15];
const cases = [
  ...whole.map(n => ['FTO',n,8*Math.floor(n/2),new Octahedron(n),(k,r)=>fto(n,r,false,k)]),
  ...whole.map(n => ['Pyraminx',n,4*(n-1),new Pyraminx(n),(k,r)=>pyr(n,r,k)]),
  ...whole.map(n => ['Megaminx',n,12*Math.floor(n/2),n===3?new Megaminx():new LayeredMinx(n),(k,r)=>n===3?baseMinx(k,r):minx(k,Math.floor(n/2),r)]),
];
const results=[];
for (const [family,size,gens,p,gen] of cases) {
  const configured = 20*size, full = 16*gens;
  const lengths = [...new Set([20,40,60,80,100,120,150,180,220,260,320,400,500,640,configured,full])]
    .filter(k=>k<=full).sort((a,b)=>a-b);
  const samples = new Map(lengths.map(k=>[k,{coverage:[],displaced:[],unsolved:0}]));
  for (let s=0;s<96;s++) {
    p.reset();
    const home=p.state.slice(), seen=new Set(), moves=[...gen(full,rng(seedOffset+27491+80021*s))];
    const step = (m, sign) => family==='Megaminx' && size===3
      ? p.turn(m.face,sign*m.direction)
      : family==='Megaminx' ? p.turn(m.face,sign*m.direction,m.layer)
      : p.turn(m.face??m.axis,m.layer,sign*m.direction);
    for (let i=0;i<moves.length;i++) {
      const m=moves[i];step(m,1);
      seen.add((m.face??m.axis)+':'+(m.layer??1));
      const x=samples.get(i+1); if(!x)continue;
      x.coverage.push(seen.size/gens);
      x.displaced.push(home.reduce((a,v,j)=>a+Number(p.state[j]!==v),0)/home.length);
      x.unsolved+=Number(!p.solved);
    }
    for (let i=moves.length-1;i>=0;i--) step(moves[i],-1);
    assert.deepEqual(p.state,home);
  }
  const long=q(samples.get(full).displaced,.10);
  // A practical mixing floor, not a uniformity claim. Q10 requires ~90% of
  // samples to hit the thresholds. High coverage avoids omitted deep slices.
  const rows=lengths.map(k=>{
    const x=samples.get(k);
    return {moves:k,coverageP10:pct(q(x.coverage,.10)),displacedP10:pct(q(x.displaced,.10)),unsolved:x.unsolved};
  });
  const recommended=rows.find(r=>r.unsolved===96&&r.coverageP10>=90&&r.displacedP10+4>=pct(long));
  results.push({family,size,generators:gens,configured,twenty:rows.find(r=>r.moves===20),recommended,reference:pct(long),rows});
}
const clockCounts = [];
for (let i=0;i<256;i++) {
  const state=new Int32Array(14);
  const scr=clock(rng(seedOffset+81923+i*23611));
  for (const m of scr) clockTurn(state,m.pins,m.wheel,m.amount);
  assert(!isSolved(state));
  for (const m of clockSolve(state)) clockTurn(state,m.pins,m.wheel,m.amount);
  assert(isSolved(state)); clockCounts.push(scr.length);
}
const largeClock=[];
for (const n of [4,7,11,15]) {
  const lengths=[...new Set([5,10,20,30,40,60,20*n])].sort((a,b)=>a-b);
  const rows=new Map(lengths.map(k=>[k,[]]));
  const width=n-1,count=width**2, corners=[0,n-2,count-n+1,count-1];
  for (let i=0;i<96;i++) {
    const random=rng(seedOffset+41381+i*71693), state=new Int32Array(2*n*n-4);
    for (let k=1;k<=lengths.at(-1);k++) {
      const seed=Math.floor(random()*2**32);
      const wheel=corners[Math.floor(random()*4)], back=random()<.5, amount=Math.floor(random()*11)-5||1;
      const pins=Array.from({length:count},(_,j)=>Boolean((Math.imul(seed^Math.floor((j+1)*2654435761),2246822519)>>>0)&0x80000000));
      genericTurn(state,n,pins,wheel,amount);
      if(rows.has(k))rows.get(k).push(state.filter(x=>x%12!==0).length/state.length);
    }
    turnRectangles(state,n,solveLargeClock(n,state));
    assert(isSolved(state));
  }
  const reference=pct(q(rows.get(lengths.at(-1)),.1));
  largeClock.push({n,reference,rows:lengths.map(k=>({moves:k,dialsOffHomeP10:pct(q(rows.get(k),.1))}))});
}
console.log(JSON.stringify({drawsPerTwisty:96,clock:{draws:256,sampledCoordinates:basis.length,nonzeroWheelTurns:[q(clockCounts,.1),q(clockCounts,.5),q(clockCounts,.9)]},largeClock,results},null,2));
