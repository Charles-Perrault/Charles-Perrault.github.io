import test from 'node:test';
import assert from 'node:assert/strict';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
import {
  axes,cells,center,stickers,moves,destinations,home,label,selects,sticker,
  dot,sub,spin,turn,fromState,isExact,scramble,
} from './model.mjs';
import {armGeometry} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32),eps=1e-8;
test('two square quarter cuts and both differently offset rectangular half cuts are exact solid rotations',()=>{
  assert.equal(cells.length,24);assert.equal(stickers.length,52);
  assert.deepEqual(axes.map(a=>a.order),[4,4,2,2]);
  assert.deepEqual(axes.map(a=>a.pivot),[[0,0,0],[0,0,0],[-1,0,0],[0,1,0]]);
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,52);assert.ok(map.every((v,j)=>destinations[i^1][v]===j));
    assert.equal(map.filter((v,j)=>v!==j).length,m.axis<2?20:16);
    for(const {id,faces} of armGeometry){
      const selected=selects(id,m),distance=p=>dot(sub(p,a.pivot),a.n)-1;
      for(const {points} of faces)for(const p of points){
        assert.ok(selected?distance(p)>=-eps:distance(p)<=eps);
        if(selected)for(const f of [.24,.56,.83])assert.ok(distance(spin(p,m,f))>=-eps);
      }
      if(!selected)continue;
      for(const face of faces.filter(f=>f.ink)){
        const to=stickers[map[face.slot]],target=armGeometry[to.id].faces.find(f=>f.slot===sticker(to.id,to.axis,to.side));
        assert.ok(Math.hypot(...sub(spin(center(id),m),center(to.id)))<eps);
        assert.ok(Math.hypot(...sub(spin(face.n,m,1,true),target.n))<eps);
      }
    }
  }
  const d2=moves.find(m=>label(m)==='D2'),u=moves.find(m=>label(m)==='U');
  const r2=moves.find(m=>label(m)==='R2');
  const ordinary=stickers.findIndex(s=>cells[s.id].p[0]===-1&&cells[s.id].p[1]===-1&&s.axis===0&&s.side===-1);
  const to=stickers[destinations[2*d2.axis][ordinary]];
  assert.equal(cells[to.id].p[0],0);assert.equal(to.axis,0);assert.equal(to.side,1);
  assert.notDeepEqual(turn(turn(home(),u),r2),turn(turn(home(),r2),u));
});
test('independent closure agrees with the pure cycle/twist state solver',()=>{
  const stats=statistics();
  assert.deepEqual(stats,{labeledStates:25918947274752000n,catalogSizes:{edge:168,corner:2160,twist:90},upperBound:712});
  const table=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),Array.from(home()));
  assert.equal(table.levels.reduce((p,l)=>p*BigInt(l.paths.size),1n),stats.labeledStates);
});
test('long fresh imported states replay legally on all four axes',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home()),offset=word.filter(m=>m.axis>=2).length;
    if(n>=45)assert.ok(offset>1);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state)))),answer=solve(imported);
    assert.deepEqual(imported,state);assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isExact(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Twinomino seed '+seed+', '+n+' scrambles ('+offset+' offset): '+answer.length+' verified turns');
  }
});
test('isolated corner twists are unreachable and split cubies cannot import',()=>{
  const facets=stickers.flatMap((s,i)=>s.id===0?[i]:[]),twisted=home();
  const [a,b,c]=facets;[twisted[a],twisted[b],twisted[c]]=[b,c,a];
  assert.throws(()=>solve(twisted),/No legal solution/);
  const d=stickers.findIndex(s=>s.id!==0),split=home();[split[a],split[d]]=[d,a];
  assert.throws(()=>fromState(split),/cannot separate/);
});
