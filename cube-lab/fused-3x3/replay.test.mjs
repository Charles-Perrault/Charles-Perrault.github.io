import test from 'node:test';
import assert from 'node:assert/strict';
import {dot,rotateOn} from '../shape-mods/geometry.mjs';
import {
  local,axes,world,worldLabel,angle,bodyCells,bodyFaces,createState,isSolved,fromState,moves,turn,inverse,scramble,
} from './model.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
test('exact multicore overlap and all six far-face detents',()=>{
  assert.equal(bodyCells.length,38);
  const worldBodies=bodyCells.map(({position,core})=>world(position,core));
  assert.equal(new Set(worldBodies.map(p=>p.join(','))).size,38);
  assert.ok(worldBodies.every(p=>p.some(q=>Math.abs(q)===1.5)));
  for(const core of [0,1]){
    const cells=bodyCells.filter(c=>c.core===core);
    assert.equal(cells.length,19);
    assert.equal(cells.flatMap(bodyFaces).filter(f=>f.at!==undefined).length,42);
  }
  assert.equal(moves.length,18);
  assert.deepEqual(moves.filter(m=>m.turns===1).map(worldLabel),['A:U','A:R','A:F','B:U','B:R','B:F']);
  for(const move of moves){
    const moving=bodyCells.filter(c=>c.core===move.core&&c.position[move.axis]===1);
    assert.equal(moving.length,9);
    const n=world(axes[move.axis],move.core,true);
    for(const p of bodyCells.filter(c=>c.core!==move.core).flatMap(c=>bodyFaces(c).flatMap(f=>f.points.map(p=>world(p,c.core))))){
      assert.ok(dot(p,n)<=1+1e-8);
    }
    for(const fraction of [0,.23,.5,.92,1]){
      for(const c of moving)for(const f of bodyFaces(c))for(const p of f.points){
        assert.ok(dot(world(rotateOn(p,move.axis,angle(move)*fraction),c.core),n)>=1-1e-8);
      }
    }
    const state=createState(),home=fromState(state);
    assert.ok(turn(state,move));
    assert.deepEqual(state[1-move.core],home[1-move.core]);
    assert.ok(turn(state,inverse(move)));
    assert.deepEqual(state,home);
  }
});
test('commuting chamber products and complete constructive 3-cycles',()=>{
  const stats=statistics();
  assert.deepEqual(stats,{corners:7,edges:9,cornerCycles:1890,edgeCycles:1344,eachStateCount:170659735142400n,totalStates:29124745198874117548277760000n,upperBound:1410});
  for(const a of moves.filter(m=>m.core===0))for(const b of moves.filter(m=>m.core===1)){
    const x=createState(),y=createState();
    assert.ok(turn(x,a)&&turn(x,b)&&turn(y,b)&&turn(y,a));
    assert.deepEqual(x,y);
  }
});
test('arbitrary depth imported chamber states replay without provenance',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[21663,1000]]){
    const start=createState(), word=scramble(start,n,rng(seed));
    for(const m of word)assert.ok(turn(start,m));
    if(n>1)assert.ok(start.every(s=>!local.isSolved(s)));
    const snapshot=fromState(JSON.parse(JSON.stringify(start.map(s=>Array.from(s)))));
    const ans=solve(snapshot);
    assert.deepEqual(snapshot,start);
    assert.ok(ans.length<=statistics().upperBound);
    for(const m of ans)assert.ok(turn(snapshot,m));
    assert.ok(isSolved(snapshot));
    console.log('Fused 3×3×3 seed '+seed+', '+n+' scramble turns: '+ans.length+' verified turns');
  }
});
test('turns through the fixed joint and impossible imports are rejected',()=>{
  const state=createState();
  assert.equal(turn(state,'A:D'),false);
  assert.ok(isSolved(state));
  local.turn(state[0],'D'); // Virtual outer turn forbidden by the joint.
  assert.throws(()=>solve(state),/unreachable/i);
  assert.throws(()=>fromState([state[0]]),RangeError);
});
