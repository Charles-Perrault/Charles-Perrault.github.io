import test from 'node:test';
import assert from 'node:assert/strict';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
import {
  D,H,HUB,axes,bySticker,stickers,world,cells,moves,destinations,home,label,selects,fromState,
  isSolved,turn,scramble,spin,dot,sub,
} from './model.mjs';
import {armGeometry,hubGeometry} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const eps=1e-8;

test('every archived quarter-turn arm or 120° hub layer respects its full solid cut volume',()=>{
  assert.equal(cells.length,69);
  assert.equal(stickers.length,138);
  assert.equal(hubGeometry.filter(f=>f.painted).length,6);
  const validLayer=(c,a,selected)=>selected?Math.abs(c-a.z*2*D)<=D+eps:Math.abs(c-a.z*2*D)>=D-eps;
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,147);assert.ok(map.every((to,src)=>destinations[i^1][to]===src));
    const validate=(p,selected)=>{
      if(a.kind==='hub')return validLayer(p[2],a,selected);
      const dist=dot(sub(p,a.pivot),a.n);
      const [lo,hi]=a.middle?[-D,D]:[-1,-D];
      return selected?dist>=lo-eps&&dist<=hi+eps:dist<=lo+eps||dist>=hi-eps;
    };
    for(const [id,{faces}] of armGeometry.entries()){
      const selected=selects(id,m),p=cells[id].p;
      if(!selected&&a.kind==='arm'&&a.arm!==cells[id].arm){
        // Trim foreign cubelet's exact horizontal rectangle to the slice.
        const horiz=[-a.n[1],a.n[0],0],bounds=a.middle?[-D,D]:[-1,-D];
        const [low,high]=bounds,arm=cells[id].arm;
        const rect=[[-D,-D],[D,-D],[D,D],[-D,D]].map(([dx,dy])=>{
          const q=sub(world([2*D*p[0]+dx,2*D*p[1]+dy,0],arm),a.pivot);
          return [dot(q,a.n),dot(q,horiz)];
        });
        const clipped=rect.filter(([x])=>x>=low-eps&&x<=high+eps);
        for(const [j,[x,y]] of rect.entries()){
          const [x2,y2]=rect[(j+1)%4];
          for(const b of bounds)if((x-b)*(x2-b)<0)clipped.push([b,y+(y2-y)*(b-x)/(x2-x)]);
        }
        if(clipped.length){
          const low=Math.min(...clipped.map(v=>v[1])),high=Math.max(...clipped.map(v=>v[1]));
          assert.ok(low>Math.hypot(1,H)||high< -Math.hypot(1,H));
        }
        continue;
      }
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
      assert.ok(a.kind==='hub'?validate(p,selects(id,m)):dot(sub(p,a.pivot),a.n)>=D-eps);
    }
  }
});

test('the Ring moves real centers of other arms, and checked corner twists distinguish quarter-turns',()=>{
  const AL=moves.find(m=>label(m)==='ALm'), ring=moves.find(m=>label(m)==='Ring');
  const state=turn(home(),ring);
  const representative=new Map(stickers.map(({id},i)=>[id,i]));
  assert.equal(cells.filter((p,id)=>cells[stickers[state[representative.get(id)]].id].arm!==p.arm).length,21);
  assert.notDeepEqual(turn(turn(home(),AL),ring),turn(turn(home(),ring),AL));
  assert.notDeepEqual(turn(turn(home(),AL),AL),home());
  assert.equal(isSolved([AL,AL,AL,AL].reduce(turn,home())),true);
});

test('an independently closed stabilizer confirms the constructive cycle/twist solver covers the whole group',()=>{
  const {labeledStates,catalogSizes,upperBound}=statistics();
  assert.deepEqual(catalogSizes,{center:1632,edge:43648,corner:14688,flip:1056,twist:306});
  assert.equal(upperBound,2817);
  const chain=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),[...home().slice(138),...home().slice(0,138)]);
  assert.equal(chain.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n),labeledStates);
  const edge=cells.findIndex(c=>c.p.filter(Boolean).length===2),e=cells[edge].p.flatMap((v,i)=>v?[bySticker.get(3*edge+i)]:[]);
  const state=home();[state[e[0]],state[e[1]]]=[state[e[1]],state[e[0]]];
  assert.throws(()=>solve(state),/No legal solution/);
});

test('deep imported mixed states replay legally without scramble history',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home());
    const ring=word.filter(m=>m.axis===HUB+1).length,hub=word.filter(m=>m.axis>=HUB).length,middle=word.filter(m=>m.axis>=6&&m.axis<HUB).length;
    if(n>=45)assert.ok(ring>0&&hub>3&&middle>3);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))));
    const answer=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isSolved(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Triple 3×3 seed '+seed+', '+n+' scramble turns ('+ring+' ring, '+hub+' hub, '+middle+' middle): '+answer.length+' verified turns');
  }
});
