import test from 'node:test';
import assert from 'node:assert/strict';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
import {
  D,axes,bySticker,stickers,world,cells,moves,destinations,home,label,selects,fromState,
  isSolved,turn,scramble,spin,dot,sub,
} from './model.mjs';
import {armGeometry,hubGeometry,cutPlanes} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const eps=1e-8;

test('every archived quarter-turn arm or 120° hub layer respects its full solid cut volume',()=>{
  assert.equal(cells.length,45);
  assert.equal(stickers.length,102);
  assert.equal(hubGeometry.filter(f=>f.painted).length,15);
  const validLayer=(c,a,selected)=>selected?Math.abs(c-a.z*2*D)<=D+eps:Math.abs(c-a.z*2*D)>=D-eps;
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,111);assert.ok(map.every((to,src)=>destinations[i^1][to]===src));
    const validate=(p,selected)=>{
      if(a.kind==='hub')return validLayer(p[2],a,selected);
      const plane=cutPlanes[m.axis],dist=dot(p,plane.n)-plane.d;
      return selected?dist>=-eps:dist<=eps;
    };
    for(const [id,{faces}] of armGeometry.entries()){
      const selected=selects(id,m),p=cells[id].p;
      for(const {points} of faces)for(const p of points){
        assert.ok(validate(p,selected));
        // Every coordinate normal to either cut stays constant for the entire turn.
        if(selected)for(const f of [.2,.57,.9])assert.ok(validate(spin(p,m,f),true));
      }
      if(!selected)continue;
      const center=world(p.map(x=>2*D*x),cells[id].arm);
      for(const [side,x] of p.entries())if(x){
        const src=bySticker.get(3*id+side),to=stickers[map[src]],dst=cells[to.id];
        const dest=world(dst.p.map(x=>2*D*x),dst.arm);
        const normal=cells[id].p.map((v,j)=>side===j?v:0),n2=dst.p.map((v,j)=>to.side===j?v:0);
        assert.ok(Math.hypot(...sub(spin(center,m),dest))<eps);
        assert.ok(Math.hypot(...sub(spin(world(normal,cells[id].arm,true),m,1,true),world(n2,dst.arm,true)))<eps);
      }
    }
    for(const {id,points} of hubGeometry)for(const p of points){
      assert.ok(validate(p,selects(id,m)));
    }
  }
});

test('the Ring moves real centers of other arms, and checked corner twists distinguish quarter-turns',()=>{
  const AL=moves.find(m=>label(m)==='AL'), ring=moves.find(m=>label(m)==='Ring');
  const state=turn(home(),ring);
  const representative=new Map(stickers.map(({id},i)=>[id,i]));
  assert.equal(cells.filter((p,id)=>cells[stickers[state[representative.get(id)]].id].arm!==p.arm).length,15);
  assert.notDeepEqual(turn(turn(home(),AL),ring),turn(turn(home(),ring),AL));
  assert.notDeepEqual(turn(turn(home(),AL),AL),home());
  assert.equal(isSolved([AL,AL,AL,AL].reduce(turn,home())),true);
});

test('an independently closed stabilizer confirms the constructive cycle/twist solver covers the whole group',()=>{
  const {labeledStates,catalogSizes,upperBound}=statistics();
  assert.deepEqual(catalogSizes,{edge:2660,corner:14688,twist:306});
  assert.equal(upperBound,1364);
  const chain=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),[...home().slice(102),...home().slice(0,102)]);
  assert.equal(chain.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n),labeledStates);
  const edge=cells.findIndex(c=>c.p.filter(Boolean).length===2),e=cells[edge].p.flatMap((v,i)=>v?[bySticker.get(3*edge+i)]:[]);
  const state=home();[state[e[0]],state[e[1]]]=[state[e[1]],state[e[0]]];
  assert.throws(()=>solve(state),/No legal solution/);
});

test('deep imported mixed states replay legally without scramble history',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home());
    const ring=word.filter(m=>m.axis===7).length,hub=word.filter(m=>m.axis>=6).length;
    if(n>=45)assert.ok(ring>0&&hub>3);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))));
    const answer=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isSolved(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Triple 3×3 seed '+seed+', '+n+' scramble turns ('+ring+' ring, '+hub+' hub): '+answer.length+' verified turns');
  }
});
