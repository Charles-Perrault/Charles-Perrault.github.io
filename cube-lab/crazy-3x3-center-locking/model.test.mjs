import assert from 'node:assert/strict';
import test from 'node:test';
import { apply,home,moves,perms,reverse,scramble,solved,turn } from './model.mjs';
import { catalog,normalize,phases,solve,validate } from './solver.mjs';
const seeded=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
test('only 4 neighboring inner caps move on each outer turn; middle turns move both circles',()=>{
  const s=home();
  for(const [i,m] of moves.entries()){
    const t=turn(s,m);
    assert.equal(t.inner.filter((v,i)=>v!==i).length,m.face<6?4:16);
    if(m.face<6){
      assert.deepEqual(t.inner.slice(4*m.face,4*m.face+4),s.inner.slice(4*m.face,4*m.face+4));
      assert.notDeepEqual(t.outer.slice(9*m.face,9*m.face+9),s.outer.slice(9*m.face,9*m.face+9));
    }else{
      assert.notDeepEqual(t.outer.filter((_,i)=>i%9===4),s.outer.filter((_,i)=>i%9===4));
    }
    assert.equal(new Set(perms[i].inner).size,24);
    assert.deepEqual(apply(t,reverse([m])),s);
    assert.deepEqual(apply(s,[m,m,m,m]),s);
  }
});
test('generated relators preserve every outer sticker and cover all 2,048 parity-even belt orientations',()=>{
  const {count,relators}=catalog();
  assert.equal(count,2048);
  for(const word of relators.values())assert.deepEqual(apply(home(),word).outer,home().outer);
});
test('rejects independently twisted belt with impossible parity and handles center rotation',()=>{
  const s=turn(home(),moves[0]);
  s.outer=home().outer;
  assert.throws(()=>validate(s),/parity/);
  const impossible=home();[impossible.inner[0],impossible.inner[1]]=[impossible.inner[1],impossible.inner[0]];
  assert.throws(()=>validate(impossible),/cyclic/);
  assert(phases(normalize(turn(home(),moves[12])).s).every(x=>x>=0));
});
test('full solver legally replays history-free state snapshots',()=>{
  assert.deepEqual(solve(home()),[]);
  for(const seed of [2,5,61,94,135,777,11991,33]){
    const s=apply(home(),scramble(32,seeded(seed)));
    const snapshot=Object.fromEntries(Object.entries(s).map(([k,v])=>[k,Array.from(v)]));
    const now=Date.now(), plan=solve(snapshot);
    assert(solved(apply(s,plan)));assert(plan.length>0);
    console.log('seed %d: %d quarter turns, %dms',seed,plan.length,Date.now()-now);
  }
});
