import test from 'node:test';
import assert from 'node:assert/strict';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
import {
  D,axes,armInk,world,cells,moves,destinations,classes,home,label,selects,fromState,isSolved,turn,scramble,spin,dot,sub,
} from './model.mjs';
import {armGeometry,hubGeometry,cutPlanes} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('independently reconstructed cuts include the entire physical volume at any turn angle',()=>{
  assert.equal(cells.length,30);
  assert.equal(hubGeometry.filter(f=>f.painted).length,12);
  assert.deepEqual(classes.map(c=>c.length),[9,9,6,6]);
  for(const [i,m] of moves.entries()){
    const map=destinations[i];
    assert.equal(new Set(map).size,36);assert.ok(map.every((to,src)=>destinations[i^1][to]===src));
    assert.equal(map.filter((v,j)=>v!==j).length,m.axis<6?6:18);
    const plane=m.axis<6?cutPlanes[m.axis]:{n:[0,0,axes[m.axis].z],d:0};
    for(const [id,{faces}] of armGeometry.entries()){
      const selected=selects(id,m), p=cells[id].p;
      const center=world([2*D*p[0],2*D*p[1],D*p[2]],cells[id].arm);
      if(selected){
        const c=cells[map[id]],dest=world([2*D*c.p[0],2*D*c.p[1],D*c.p[2]],c.arm);
        assert.ok(Math.hypot(...sub(spin(center,m),dest))<1e-7);
      }
      for(const {points} of faces)for(const p of points){
        const side=dot(p,plane.n)-plane.d;
        assert.ok(selected?side>=-1e-8:side<=1e-8);
        if(selected)for(const f of [.2,.57,.9])assert.ok(dot(spin(p,m,f),plane.n)>=plane.d-1e-8);
      }
    }
    for(const {id,points} of hubGeometry)for(const p of points){
      assert.ok(selects(id,m)?dot(p,plane.n)>=plane.d-1e-8:dot(p,plane.n)<=plane.d+1e-8);
    }
  }
});

test('the coupling moves actual arm pieces between chambers and the exact group is not a product',()=>{
  const top=moves.find(m=>label(m)==='Top');
  const state=turn(home(),top);
  assert.equal(cells.filter((p,i)=>cells[state[i]].arm!==p.arm).length,15);
  const al=moves.find(m=>label(m)==='AL');
  assert.notDeepEqual(turn(turn(home(),al),top),turn(turn(home(),top),al));
  const result=statistics();
  assert.deepEqual(result,{counts:[168,168,40,40],labeledStates:153593761628160000n,upperBound:404});
  const chain=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),[30,33,...classes.flat()]);
  assert.equal(chain.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n),result.labeledStates);
  for(const orbit of classes){
    assert.equal(new Set(orbit.map(id=>cells[id].p.map((v,j)=>v?armInk(id,j):'-').join('/'))).size,orbit.length);
  }
});

test('deep state-only imports containing both hub sheets and arm moves replay legally',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[21663,1000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home()),hubTurns=word.filter(m=>m.axis>=6).length;
    if(n>=45)assert.ok(hubTurns>3);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))));
    const answer=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isSolved(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Triple Fused Domino seed '+seed+', '+n+' scramble turns ('+hubTurns+' hub): '+answer.length+' verified turns');
  }
});

test('rejects incompatible corner/edge parity and invalid isolated hub swaps',()=>{
  const state=home(),[a,b]=classes[0];
  [state[a],state[b]]=[state[b],state[a]];
  assert.throws(()=>solve(state),/parity/i);
  const malformed=home();[malformed[30],malformed[31]]=[31,30];
  assert.throws(()=>fromState(malformed),/orbit/i);
});
