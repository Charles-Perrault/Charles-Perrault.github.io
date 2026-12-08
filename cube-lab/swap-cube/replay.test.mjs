import test from 'node:test';
import assert from 'node:assert/strict';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
import {
  arms,axes,cells,HUB,stickers,moves,destinations,home,label,scale,sticker,selects,world,pivot,
  dot,sub,spin,turn,fromState,isSolved,isExact,scramble,
} from './model.mjs';
import {armGeometry} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32),eps=1e-8;
test('exact separated cube volumes, all 20 local 90° cuts and both 72° pentagonal swaps',()=>{
  assert.equal(cells.length,40);assert.equal(stickers.length,120);
  for(const i of arms)for(const j of arms)if(i!==j){
    // Each rotating quarter chamber is inside its original radius-√3
    // sphere, even during a local turn. Foreign spheres never meet.
    assert.ok(Math.hypot(...sub(pivot(i),pivot(j)))>2*Math.sqrt(3));
  }
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,120);assert.ok(map.every((v,j)=>destinations[i^1][v]===j));
    assert.equal(map.filter((v,j)=>v!==j).length,m.axis<HUB?12:60);
    for(const {id,faces} of armGeometry){
      const homeCell=cells[id],selected=selects(id,m);
      const same=a.kind==='hub'||a.arm===homeCell.arm;
      const region=p=>a.kind==='hub'?p[2]*a.z:dot(sub(p,a.pivot),a.n)*a.layer;
      if(same)for(const {points} of faces){
        for(const p of points){
          assert.ok(selected?region(p)>=-eps:region(p)<=eps);
          if(selected)for(const f of [.24,.56,.83])assert.ok(region(spin(p,m,f))>=-eps);
        }
      }
      if(!selected)continue;
      const {arm,p}=cells[stickers[map[sticker(id,0)]].id];
      assert.ok(Math.hypot(...sub(spin(world(scale(homeCell.p,.5),homeCell.arm),m),world(scale(p,.5),arm)))<eps);
      for(const face of faces.filter(f=>f.ink)){
        const to=stickers[map[sticker(id,face.axis)]],n=armGeometry[to.id].faces.find(f=>f.axis===to.axis&&f.ink).n;
        assert.ok(Math.hypot(...sub(spin(face.n,m,1,true),n))<eps);
      }
    }
  }
});
test('shared swaps transfer a full sheet among all five chambers; independently proven full corner group',()=>{
  const top=moves.find(m=>label(m)==='Top swap'),arm=moves.find(m=>label(m)==='AL');
  const swapped=turn(home(),top);
  assert.equal(cells.filter((c,id)=>cells[stickers[swapped[sticker(id,2)]].id].arm!==c.arm).length,20);
  assert.notDeepEqual(turn(turn(home(),arm),top),turn(turn(home(),top),arm));
  // Simultaneously rotating both complete sheets is not a scramble under
  // the archive's visible face-uniformity criterion.
  const bottom=moves.find(m=>label(m)==='Bottom swap');
  assert.ok(isSolved(turn(turn(home(),top),bottom)));
  const stats=statistics();
  assert.equal(stats.cycles,177840);assert.equal(stats.twists,1560);assert.equal(stats.upperBound,2003);
  const table=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),Array.from(home()));
  assert.equal(table.levels.reduce((p,l)=>p*BigInt(l.paths.size),1n),stats.labeledStates);
});
test('deep state-only imports replay legally on all cuts',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home()),shared=word.filter(m=>m.axis>=HUB).length;
    if(n>=45)assert.ok(shared>1);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state)))),answer=solve(imported);
    assert.deepEqual(imported,state);assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isExact(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Swap Cube seed '+seed+', '+n+' scrambles ('+shared+' shared): '+answer.length+' verified turns');
  }
});
test('rejects isolated corner twists or stickers from different corners',()=>{
  const twisted=home();[twisted[0],twisted[1],twisted[2]]=[1,2,0];
  assert.throws(()=>solve(twisted),/No legal solution/);
  const split=home();[split[0],split[3]]=[3,0];
  assert.throws(()=>fromState(split),/cannot separate/);
});
