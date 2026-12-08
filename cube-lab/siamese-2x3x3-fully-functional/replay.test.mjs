import test from 'node:test';
import assert from 'node:assert/strict';
import {
  axes,ARM_COUNT,HUB,cells,moves,destinations,stickers,home,label,selects,fromState,isExact,isSolved,turn,
  scramble,spin,dot,world,sub,sticker,
} from './model.mjs';
import {armGeometry,hubGeometry} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const eps=1e-8;

test('all local 180° cuts and both shared 180° cuts are continuous separating planes',()=>{
  assert.equal(cells.length,20);assert.equal(stickers.length,52);
  assert.equal(hubGeometry.filter(f=>f.painted).length,8);
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,52);assert.ok(map.every((to,src)=>destinations[i^1][to]===src));
    assert.equal(map.filter((v,j)=>j!==v).length,m.axis<HUB?16:26);
    const s=p=>a.kind==='hub'?a.z*p[2]:dot(sub(p,a.pivot),a.n)-1;
    for(const {id,n,points} of [...armGeometry.flatMap(c=>c.faces),...hubGeometry]){
      const selected=selects(id,m);
      assert.ok(points.every(p=>selected?s(p)>=-eps:s(p)<=eps));
      if(selected)for(const f of [.18,.53,.87])assert.ok(points.every(p=>s(spin(p,m,f))>=-eps));
      if(!selected||id>=ARM_COUNT)continue;
      const sourceCell=cells[id],center=world(sourceCell.p,sourceCell.arm);
      const baseDest=stickers[map[sticker(id,2)]].id,target=cells[baseDest];
      assert.ok(Math.hypot(...sub(spin(center,m),world(target.p,target.arm)))<eps);
      const axis=armGeometry[id].faces.find(f=>f.ink&&f.n===n)?.axis;
      if(axis!==undefined){
        const marker=stickers[map[sticker(id,axis)]],targetFace=armGeometry[marker.id].faces.find(f=>f.axis===marker.axis&&f.ink);
        assert.ok(Math.hypot(...sub(spin(n,m,1,true),targetFace.n))<eps);
      }
    }
  }
});
test('the shared sheets transfer ten actual cubies, and the state group is not a disjoint product',()=>{
  const top=moves.find(m=>label(m)==='Top'),al=moves.find(m=>label(m)==='AR'),state=turn(home(),top);
  assert.equal(cells.filter((c,i)=>cells[stickers[state[sticker(i,2)]].id].arm!==c.arm).length,10);
  assert.ok(!isSolved(state));
  assert.notDeepEqual(turn(turn(home(),al),top),turn(turn(home(),top),al));
  assert.deepEqual(statistics(),{labeledStates:298598400n,upperBound:387});
  assert.equal(isExact(turn(turn(home(),al),al)),true);
  const orbits=new Set();
  for(const c of cells){
    if(c.p.every(Boolean))orbits.add(c.p[0]*c.p[1]*c.p[2]>0);
  }
  assert.equal(orbits.size,2);
});
test('fresh deep imported mixed states replay legally from labeled stickers only',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home());
    const shared=word.filter(m=>m.axis>=HUB).length;
    if(n>=45)assert.ok(shared>3);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state)))),answer=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isExact(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Siamese seed '+seed+', '+n+' scramble turns ('+shared+' shared): '+answer.length+' verified turns');
  }
});
test('single corner twists and split stickers are not accepted as legally reachable',()=>{
  const state=home(),id=cells.findIndex(c=>c.p.every(Boolean));
  const x=sticker(id,0),y=sticker(id,1),z=sticker(id,2);
  [state[x],state[y],state[z]]=[y,z,x];
  assert.throws(()=>solve(state),/No legal solution/);
  const split=home();[split[0],split[split.length-1]]=[split.at(-1),split[0]];
  assert.throws(()=>fromState(split),/cannot separate/);
});
