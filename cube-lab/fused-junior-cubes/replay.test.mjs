import test from 'node:test';
import assert from 'node:assert/strict';
import {
  axes,bodyCells,bodyFaces,chambers,createState,fromState,isSolved,jointCenter,jointRadius,
  moves,scramble,turn,world,
} from './model.mjs';
import {solve,statistics} from './solver.mjs';
import {statistics as otherStats} from '../fused-cubes-2/solver.mjs';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const eps=1e-8;

test('all archived 3×3 and 2×2 outer cuts are separated from the other chamber by the fixed joint planes',()=>{
  const sizes=chambers.map(c=>c.size);
  assert.deepEqual(sizes,[3,2]);
  assert.deepEqual(bodyCells.reduce((a,c)=>(a[c.core]++,a),[0,0]),[19,7]);
  const corners=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x,y,z].map((v,i)=>jointCenter[i]+v*jointRadius))));
  for(const m of moves){
    const {core,axis,layer}=m,cut=[0,0,0];cut[axis]=layer-.5;
    const normal=world(axes[axis],core,true),d=dot(world(cut,core),normal);
    const action=p=>dot(p,normal)-d;
    for(const p of corners)assert.ok(action(p)<=eps);
    for(const cell of bodyCells){
      const selected=core===cell.core&&cell.position[axis]===layer;
      for(const {points} of bodyFaces(cell))for(const p of points){
        assert.ok(selected?action(world(p,cell.core))>=-eps:action(world(p,cell.core))<=eps);
      }
    }
    assert.equal(new Set(m.map).size,m.map.length);
    const n=m.map.filter((v,i)=>v!==i).length;
    assert.equal(n,core===0?20:12);
  }
});
test('exact chamber orbit orders differ from the existing asymmetric Fused Cubes 2',()=>{
  const result=statistics();
  const observed=chambers.map(c=>{
    const chain=stabilizer(c.moves.filter(m=>m.turns===1).flatMap((m,i)=>action(m.map,i)),Array.from(c.createState()));
    return chain.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n);
  });
  assert.deepEqual(observed,[result.smallStates,result.bigStates]);
  assert.notEqual(result.totalStates,otherStats().totalStates);
  assert.equal(result.totalStates,627031172470800384000n);
  const bad=createState(),fixed=chambers[1].positions.get('-0.5,-0.5,-0.5');
  bad[1][fixed[0]]=fixed[1];bad[1][fixed[1]]=fixed[0];
  assert.throws(()=>solve(bad),/anchored corner/);
});
test('serial deep scrambles from both chambers solve from an exported state with independent legal replay',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[60,1000],[394861,4000]]){
    const state=createState(),generated=scramble(state,n,rng(seed));
    generated.forEach(m=>assert.ok(turn(state,m)));
    const serialized=JSON.stringify(state.map(s=>Array.from(s)));
    const imported=fromState(JSON.parse(serialized));
    const word=solve(imported);
    assert.deepEqual(imported,state);
    assert.ok(word.length<=statistics().upperBound);
    word.forEach(m=>assert.ok(turn(imported,m)));
    assert.ok(isSolved(imported));
    console.log('Fused Junior seed '+seed+', '+n+' scramble turns: '+word.length+' verified turns');
  }
});
