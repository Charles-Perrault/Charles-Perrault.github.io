import test from 'node:test';
import assert from 'node:assert/strict';
import {
  axes,bodyCells,bodyFaces,chambers,createState,fromState,isSolved,
  moves,scramble,turn,world,
} from './model.mjs';
import {solve,statistics} from './solver.mjs';
import {statistics as juniorStats} from '../fused-junior-cubes/solver.mjs';
import {statistics as otherStats} from '../fused-cubes-2/solver.mjs';
import {action,stabilizer} from '../gear-cube/stabilizer.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const eps=1e-8;

test('all six main 3×3 cuts and three small outer cuts remain separated at every angle',()=>{
  assert.deepEqual(chambers.map(c=>c.size),[3,3]);
  assert.deepEqual(bodyCells.reduce((a,c)=>(a[c.core]++,a),[0,0]),[25,27]);
  assert.equal(moves.filter(m=>m.layer===0).length,9);
  for(const m of moves){
    const {core,axis,layer}=m,cut=[0,0,0];cut[axis]=layer;
    const normal=world(axes[axis],core,true),d=dot(world(cut,core),normal),
      width=Math.abs(dot(world(axes[axis],core),normal)-dot(world([0,0,0],core),normal));
    const action=p=>dot(p,normal)-d;
    const inLayer=p=>Math.abs(action(p))<=width/2+eps;
    const outside=p=>layer===0?Math.abs(action(p))>=width/2-eps:action(p)<=-width/2+eps;
    for(const cell of bodyCells){
      const selected=core===cell.core&&cell.position[axis]===layer;
      for(const {points} of bodyFaces(cell))for(const p of points){
        assert.ok(selected?inLayer(world(p,cell.core)):outside(world(p,cell.core)));
      }
    }
    assert.equal(new Set(m.map).size,m.map.length);
    assert.equal(m.map.filter((v,i)=>v!==i).length,layer===0?12:20);
  }
});
test('exact chamber orbit orders differ from the existing asymmetric Fused Cubes 2',()=>{
  const result=statistics();
  const observed=chambers.map(c=>{
    const chain=stabilizer(c.moves.filter(m=>m.turns===1).flatMap((m,i)=>action(m.map,i)),Array.from(c.createState()));
    return chain.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n);
  });
  assert.deepEqual(observed,[result.largeStates,result.smallStates]);
  assert.notEqual(result.totalStates,otherStats().totalStates);
  assert.notEqual(result.totalStates,juniorStats().totalStates);
  assert.equal(result.totalStates,7381375423202656351435515494400000n);
  const bad=createState(),fixed=chambers[1].positions.get('-1,-1,-1');
  bad[1][fixed[0]]=fixed[1];bad[1][fixed[1]]=fixed[0];
  assert.throws(()=>solve(bad),/fixed-region or parity/);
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
    console.log('Fused Keychain seed '+seed+', '+n+' scramble turns: '+word.length+' verified turns');
  }
});
