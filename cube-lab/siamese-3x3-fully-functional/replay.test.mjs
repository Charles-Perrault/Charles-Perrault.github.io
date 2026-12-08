import test from 'node:test';
import assert from 'node:assert/strict';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
import {
  axes,ARM_COUNT,HUB,cells,moves,destinations,stickers,home,label,selects,fromState,isExact,isSolved,turn,
  scramble,spin,dot,world,sub,sticker,
} from './model.mjs';
import {armGeometry,hubGeometry} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const eps=1e-8;

test('all local 90° cuts and all three shared 180° cuts are continuous separating planes',()=>{
  assert.equal(cells.length,48);assert.equal(stickers.length,92);
  assert.equal(hubGeometry.filter(f=>f.painted).length,2);
  for(const [i,m] of moves.entries()){
    const map=destinations[i],a=axes[m.axis];
    assert.equal(new Set(map).size,92);assert.ok(map.every((to,src)=>destinations[i^1][to]===src));
    assert.equal(map.filter((v,j)=>j!==v).length,m.axis<4?20:m.axis<HUB?12:a.z===0?20:36);
    const s=p=>a.kind==='hub'?p[2]-a.z:dot(sub(p,a.pivot),a.n)-a.layer;
    for(const {id,n,points} of [...armGeometry.flatMap(c=>c.faces),...hubGeometry]){
      const selected=selects(id,m);
      assert.ok(points.every(p=>selected?Math.abs(s(p))<=1+eps:Math.abs(s(p))>=1-eps));
      if(selected)for(const f of [.18,.53,.87])assert.ok(points.every(p=>Math.abs(s(spin(p,m,f)))<=1+eps));
      if(!selected||id>=ARM_COUNT)continue;
      const sourceCell=cells[id],center=world(sourceCell.p,sourceCell.arm);
      const initialMarker=stickers.findIndex(s=>s.id===id);
      const baseDest=initialMarker<0?cells.findIndex(c=>Math.hypot(...sub(spin(center,m),world(c.p,c.arm)))<eps):stickers[map[initialMarker]].id,target=cells[baseDest];
      assert.ok(Math.hypot(...sub(spin(center,m),world(target.p,target.arm)))<eps);
      const axis=armGeometry[id].faces.find(f=>f.ink&&f.n===n)?.axis;
      if(axis!==undefined){
        const marker=stickers[map[sticker(id,axis)]],targetFace=armGeometry[marker.id].faces.find(f=>f.axis===marker.axis&&f.ink);
        assert.ok(Math.hypot(...sub(spin(n,m,1,true),targetFace.n))<eps);
      }
    }
  }
});
test('each shared sheet transfers sixteen tiles and the exact full group is not a disjoint product',()=>{
  const al=moves.find(m=>label(m)==='AR'),top=moves.find(m=>label(m)==='Top');
  for(const labelText of ['Top','Ring','Bottom']){
    const m=moves.find(m=>label(m)===labelText),a=axes[m.axis];
    const transferred=cells.filter((c,i)=>{
      if(!selects(i,m))return false;
      const dest=spin(world(c.p,c.arm),m);
      return cells.some(other=>other.arm!==c.arm&&Math.hypot(...sub(world(other.p,other.arm),dest))<eps);
    });
    assert.equal(transferred.length,16);
    assert.ok(transferred.every(c=>c.p[2]===a.z));
  }
  assert.notDeepEqual(turn(turn(home(),al),top),turn(turn(home(),top),al));
  const stats=statistics();
  assert.deepEqual(stats.catalogSizes,{center:440,edge:12320,corner:3960,flip:462,twist:132});
  assert.equal(stats.upperBound,1693);
  const chain=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),[...home()]);
  assert.equal(chain.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n),stats.labeledStates);
});
test('fresh deep imported mixed states replay legally from labeled stickers only',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const word=scramble(home(),n,rng(seed)),state=word.reduce(turn,home());
    const shared=word.filter(m=>m.axis>=HUB).length,ring=word.filter(m=>m.axis===HUB+1).length;
    if(n>=45)assert.ok(shared>3&&ring>0);
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state)))),answer=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(answer.length<=statistics().upperBound);
    assert.ok(isExact(answer.reduce((p,m)=>{const next=turn(p,m);assert.ok(next);return next;},imported)));
    console.log('Siamese seed '+seed+', '+n+' scramble turns ('+shared+' shared, '+ring+' Ring): '+answer.length+' verified turns');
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
