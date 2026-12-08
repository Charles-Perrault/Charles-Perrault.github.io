import {test} from 'node:test';
import assert from 'node:assert/strict';
import {axes,home,inverse,moves,phase,read,turn,write,key,pieces} from './model.mjs';
import {canonicalShape,table} from './shape.mjs';
import {solve,solved} from './solver.mjs';
const h=home();
test('archived standard variant leaves 44 pieces and uses 12 edge axes with jumbling',()=>{
  assert.equal(pieces.length,44);
  assert.equal(axes.length,12);
  assert.equal(moves(h).length,60);
  assert.equal(new Set(moves(h).map(m=>m.axis)).size,12);
  for(const move of moves(h)){
    const q=turn(h,move);
    assert.equal(key(turn(q,inverse(move))),key(h));
    if(move.to!==3){
      assert.notEqual(canonicalShape(q),canonicalShape(h));
      assert.ok(new Set(moves(q).map(m=>m.axis)).size<12);
    }
  }
});
test('native three-turn shape lookup contains 5,105 states',()=>assert.equal(table().size,5105));
test('fresh full-jumble imports solve legally, without a move word in their snapshot',()=>{
  let peak=0;
  for(const [seed,n] of [...Array.from({length:20},(_,i)=>[i+37,100]),[821,1000],[23748,10_000]]){
    let q=home(),s=seed;
    const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
    let tilted=0;
    for(let i=0;i<n;i++){
      const choices=moves(q),m=choices[Math.floor(rand()*choices.length)];
      q=turn(q,m);
      assert.ok(q);
      assert.ok(axes.every((_,i)=>phase(q,i)>=0));
      if(![0,3].includes(m.to))tilted++;
    }
    assert.ok(tilted>0);
    const saved=JSON.parse(JSON.stringify(write(q)));
    assert.deepEqual(Object.keys(saved),['puzzle','version','poses']);
    const restored=read(saved);
    let slow=false;
    const solution=solve(restored,({label})=>{if(label.startsWith('Searching additional')) {slow=true;throw Error('Pilot left the fast verified stage for seed '+seed);}});
    assert.equal(slow,false);
    const final=solution.reduce((s,m)=>{const next=turn(s,m);assert.ok(next);return next;},restored);
    assert.ok(solved(final));
    peak=Math.max(peak,solution.length);
  }
  assert.ok(peak<5000);
});
test('rejects malformed files',()=>{
  assert.throws(()=>read({...write(h),puzzle:'curvy-copter-plus'}),/state/);
  const q=write(h);q.poses[0][1]=.9;
  assert.throws(()=>read(q),/pose/);
});
