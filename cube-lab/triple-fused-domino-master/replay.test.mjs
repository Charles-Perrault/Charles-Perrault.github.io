import test from 'node:test';
import assert from 'node:assert/strict';
import {
  D,H,HUB,ARM_COUNT,STATE_COUNT,add,axes,armInk,world,cells,moves,destinations,classes,
  home,label,selects,fromState,isSolved,turn,scramble,spin,dot,sub,
} from './model.mjs';
import {armGeometry,hubGeometry} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const eps=1e-8;

test('all twelve local cuts and the two hub cuts are continuously collision-free',()=>{
  assert.equal(cells.length,48);
  assert.equal(hubGeometry.filter(f=>f.painted).length,6);
  assert.deepEqual(classes.map(c=>c.length),[9,9,12,12,6]);
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,STATE_COUNT);
    assert.ok(map.every((to,src)=>destinations[i^1][to]===src));
    assert.equal(map.filter((v,j)=>v!==j).length,m.axis<HUB?6:27);
    const axisDot=p=>dot(sub(p,a.pivot),a.n);
    const zSide=p=>p[2]*a.z;
    const middle=a.middle, range=middle?[-D,D]:[-1,-D];
    const inSlice=p=>a.kind==='hub'?zSide(p)>=-eps:axisDot(p)>=range[0]-eps&&axisDot(p)<=range[1]+eps;
    const outside=p=>a.kind==='hub'?zSide(p)<=eps:axisDot(p)<=range[0]+eps||axisDot(p)>=range[1]-eps;
    for(const [id,{faces}] of armGeometry.entries()){
      const selected=selects(id,m), {p,arm}=cells[id];
      const center=world([2*D*p[0],2*D*p[1],D*p[2]],arm);
      if(selected){
        const c=cells[map[id]],dest=world([2*D*c.p[0],2*D*c.p[1],D*c.p[2]],c.arm);
        assert.ok(Math.hypot(...sub(spin(center,m),dest))<1e-7);
      }
      if(selected||a.kind==='hub'||arm===a.arm){
        for(const {points} of faces)for(const p of points)assert.ok(selected?inSlice(p):outside(p));
        continue;
      }
      // Foreign arms may intersect the infinite middle slab on paper, but
      // not within the finite rotation cylinder. Clip their exact xy bounds
      // to that slab, then compare their nearest transverse coordinate to
      // the maximal rotating radius. z can only increase their distance.
      const horiz=[-a.n[1],a.n[0],0];
      const polygon=[[-D,-D],[D,-D],[D,D],[-D,D]].map(([dx,dy])=>{
        const q=world(add([2*D*p[0],2*D*p[1],0],[dx,dy,0]),arm);
        return [axisDot(q),dot(sub(q,a.pivot),horiz)];
      });
      const clipped=polygon.filter(([x])=>x>=range[0]-eps&&x<=range[1]+eps);
      for(const [j,[x,y]] of polygon.entries()){
        const [x2,y2]=polygon[(j+1)%4];
        for(const b of range)if((x-b)*(x2-b)<0)clipped.push([b,y+(y2-y)*(b-x)/(x2-x)]);
      }
      if(!clipped.length)continue;
      const low=Math.min(...clipped.map(v=>v[1])),high=Math.max(...clipped.map(v=>v[1]));
      assert.ok(low>Math.hypot(1,H)||high< -Math.hypot(1,H));
    }
    for(const {id,points} of hubGeometry)for(const p of points){
      assert.ok(a.kind==='hub'?(selects(id,m)?inSlice(p):outside(p)):axisDot(p)>=D-eps);
    }
  }
});

test('the hub couples chambers and the new middle moves exchange cap centers',()=>{
  const top=moves.find(m=>label(m)==='Top'),mid=moves.find(m=>label(m)==='ALm'),st=turn(home(),top);
  assert.equal(cells.filter((p,i)=>cells[st[i]].arm!==p.arm).length,24);
  assert.equal(classes[4].filter(i=>turn(home(),mid)[i]!==i).length,2);
  assert.notDeepEqual(turn(turn(home(),mid),top),turn(turn(home(),top),mid));
  for(const orbit of classes){
    assert.equal(new Set(orbit.map(id=>cells[id].p.map((v,j)=>v?armInk(id,j):'-').join('/'))).size,orbit.length);
  }
  const parity=(perm,orbit)=>orbit.reduce((s,a,i)=>s+orbit.slice(i+1).filter(b=>perm[a]>perm[b]).length,0)%2;
  for(const map of destinations){
    const [a,b,c,d]=classes.map(orbit=>parity(map,orbit));
    assert.equal(a,b);assert.equal(a,c^d);
  }
  const factorial=n=>Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((a,b)=>a*b,1n);
  const expected=classes.reduce((s,c)=>s*factorial(c.length),9n)/4n;
  // The independently derived parity bound equals the exact closed chain.
  assert.deepEqual(statistics(),{labeledStates:expected,upperBound:2785,orbitSizes:[9,9,12,12,6]});
  const bad=home(),[x,y]=classes[1];[bad[x],bad[y]]=[bad[y],bad[x]];
  assert.throws(()=>solve(bad),/No legal solution/i);
  const badHub=home();[badHub[48],badHub[49]]=[49,48];
  assert.throws(()=>fromState(badHub),/wrong orbit/i);
});

test('fresh state-only imports with deep mixed middle, outer, and hub moves solve legally',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[9123,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home());
    const middle=word.filter(m=>m.axis>=6&&m.axis<HUB).length,hub=word.filter(m=>m.axis>=HUB).length;
    if(n>=45)assert.ok(middle>3&&hub>3);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))));
    const answer=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isSolved(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Master seed '+seed+', '+n+' scramble turns ('+middle+' middle, '+hub+' hub): '+answer.length+' verified turns');
  }
});
