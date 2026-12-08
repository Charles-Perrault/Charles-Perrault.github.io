import test from 'node:test';
import assert from 'node:assert/strict';
import {dot,rotateOn} from '../shape-mods/geometry.mjs';
import {chambers,axes,world,worldLabel,angle,bodyCells,bodyFaces,createState,isSolved,fromState,moves,turn,inverse,scramble,jointCenter} from './model.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
test('asymmetric chambers and every allowed turn support stays outside the other chamber',()=>{
  assert.deepEqual(chambers.map(c=>c.size),[2,3]);
  assert.deepEqual([0,1].map(core=>bodyCells.filter(c=>c.core===core).length),[7,26]);
  const centers=bodyCells.map(({position,core})=>world(position,core).join(','));
  assert.equal(new Set(centers).size,33);
  assert.ok(!centers.includes(jointCenter.join(',')));
  assert.deepEqual(moves.filter(m=>m.turns===1).map(worldLabel),['A:U','A:R','A:F','B:U','B:R','B:F','B:M','B:E','B:S']);
  for(const move of moves){
    const moving=bodyCells.filter(c=>c.core===move.core&&c.position[move.axis]===move.layer);
    assert.equal(moving.length,move.core===0?4:9);
    const n=world(axes[move.axis],move.core,true), plane=dot(world([0,0,0],move.core),n)+move.layer-.5;
    for(const p of bodyCells.filter(c=>c.core!==move.core).flatMap(c=>bodyFaces(c).flatMap(f=>f.points.map(p=>world(p,c.core))))){
      assert.ok(dot(p,n)<=plane+1e-8);
    }
    for(const fraction of [0,.23,.5,.92,1]){
      for(const c of moving)for(const f of bodyFaces(c))for(const p of f.points){
        assert.ok(dot(world(rotateOn(p,move.axis,angle(move)*fraction),c.core),n)>=plane-1e-8);
      }
    }
    const state=createState(),home=fromState(state);
    assert.ok(turn(state,move));assert.deepEqual(state[1-move.core],home[1-move.core]);
    assert.ok(turn(state,inverse(move)));assert.deepEqual(state,home);
  }
});
test('chamber actions commute, complete catalog coverage includes every middle slice',()=>{
  assert.deepEqual(statistics(),{
    smallStates:3674160n,largeStates:43252003274489856000n,totalStates:158914780350999649320960000n,
    centerFrames:24,cornerCycles:1890,edgeCycles:3520,upperBound:742,
  });
  for(const a of moves.filter(m=>m.core===0))for(const b of moves.filter(m=>m.core===1)){
    const x=createState(),y=createState();
    assert.ok(turn(x,a)&&turn(x,b)&&turn(y,b)&&turn(y,a));
    assert.deepEqual(x,y);
  }
  const c=chambers[1], centerSlots=[...c.positions.values()].filter(p=>p.length===1).flat();
  for(const name of ['B:M','B:E','B:S']){
    const state=createState();assert.ok(turn(state,name));
    assert.ok(centerSlots.some(i=>state[1][i]!==i));assert.deepEqual(state[0],c.createState().slice(0,24));
  }
});
test('1,000-turn imported inputs contain genuine slice turns and replay to both chambers solved',()=>{
  for(const [seed,n] of [[1,1],[66,15],[112,45],[819,90],[1904,250],[21663,1000]]){
    const state=createState(),word=scramble(state,n,rng(seed));for(const m of word)assert.ok(turn(state,m));
    const sliceTurns=word.filter(m=>m.layer===0).length;
    if(n>15)assert.ok(sliceTurns>3);
    const importState=fromState(JSON.parse(JSON.stringify(state.map(s=>Array.from(s)))));
    const ans=solve(importState);
    assert.deepEqual(importState,state);
    assert.ok(ans.length<=statistics().upperBound);
    for(const m of ans)assert.ok(turn(importState,m));
    assert.ok(isSolved(importState));
    console.log('Fused Cubes 2 seed '+seed+', '+n+' scramble turns ('+sliceTurns+' slices): '+ans.length+' verified turns');
  }
});
test('invalid center rotations and the anchor are not accepted as solvable',()=>{
  const snapshot=createState();
  assert.equal(turn(snapshot,'A:M'),false);
  assert.equal(turn(snapshot,'B:D'),false);
  const [a,b]=[...chambers[1].positions.values()].filter(p=>p.length===1).map(p=>p[0]);
  [snapshot[1][a],snapshot[1][b]]=[snapshot[1][b],snapshot[1][a]];
  assert.throws(()=>solve(snapshot),/Unreachable/i);
  const bad=createState(),anchor=chambers[0].positions.get('-0.5,-0.5,-0.5');
  [bad[0][anchor[0]],bad[0][anchor[1]],bad[0][anchor[2]]]=[anchor[1],anchor[2],anchor[0]];
  assert.throws(()=>solve(bad),/anchor/i);
});
