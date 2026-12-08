import test from 'node:test';
import assert from 'node:assert/strict';
import * as block from './model.mjs';
import * as stripes from '../fused-3-stripes/model.mjs';
import * as swing from '../fused-swing/model.mjs';
import * as spindle from '../fused-spindle/model.mjs';
import * as fork from '../fused-fork/model.mjs';
import * as twist from '../fused-twist/model.mjs';
import * as clock from '../fused-clock/model.mjs';
import * as devil from '../devils-bandage-cube/model.mjs';
import * as stripe from '../bandaged-3/model.mjs';
import {REACHABLE as bicubeStates} from '../bicube/solver.mjs';
import {fusedClockStatistics} from '../fused-clock/solver.mjs';
import {devilsBandageStatistics} from '../devils-bandage-cube/solver.mjs';
import {bandagedStatistics} from '../bandaged-3/solver.mjs';
import {fusedBlockStatistics,solveFusedBlock} from './solver.mjs';
import {fusedStripesStatistics,solveFusedStripes} from '../fused-3-stripes/solver.mjs';
import {fusedSwingStatistics} from '../fused-swing/solver.mjs';
import {fusedSpindleStatistics} from '../fused-spindle/solver.mjs';
import {fusedForkStatistics} from '../fused-fork/solver.mjs';
import {fusedTwistStatistics} from '../fused-twist/solver.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const cases=[
  [block,'Block',fusedBlockStatistics,solveFusedBlock,[7,6],['R','F'],4,{1:2,2:2},3110400n,12441600n,1034],
  [stripes,'3 Stripes',fusedStripesStatistics,solveFusedStripes,[7,2,2,2],['D','R','F'],2700,{1:882,2:1440,3:378},7464960n,20155392000n,381],
];
function graph(model,check=null){
  const {bandagePose,poseKey,composePermutation,canTurnPose,inverseMove,createState}=model;
  const root=createState(), home=bandagePose(root), q=new Map([[poseKey(home),root]]), degree={};
  for(const state of q.values()){
    const pose=bandagePose(state),edges=model.moves.filter(m=>m.side&&canTurnPose(pose,m));
    const faces=edges.length/3;degree[faces]=(degree[faces]??0)+1;
    check?.(pose,home);
    for(const move of edges){
      const next=composePermutation(state,move.map),after=bandagePose(next);
      assert.ok(canTurnPose(after,inverseMove(move)));
      const k=poseKey(after);if(!q.has(k))q.set(k,next);
    }
  }
  return {poses:q.size,degree};
}
test('archived bandage inventories, original blocked faces, and rigid core',()=>{
  for(const [m,,stat,,groups,start,poses,degree,fiber,states,limit] of cases){
    assert.deepEqual(m.bandages.map(b=>b.length),groups);
    assert.equal(new Set(m.bandages.flat().map(p=>p.join(','))).size,groups.reduce((a,b)=>a+b));
    assert.deepEqual([...new Set(m.legalMoves(m.createState()).map(m=>m.face))],start);
    assert.deepEqual(graph(m,(pose,home)=>{
      assert.deepEqual(pose[0],home[0]);
      for(const axis of [0,1,2])assert.equal(m.canTurnPose(pose,{axis,side:0}),false);
    }),{poses,degree});
    const s=stat();
    assert.equal(s.poses,poses);assert.equal(s.fiberSize,fiber);assert.equal(s.positions,states);assert.equal(s.upperBound,limit);
  }
});
test('new pose graph signatures are different from all comparison bandages',()=>{
  const fingerprint=m=>JSON.stringify(graph(m));
  assert.notEqual(fingerprint(block),fingerprint(stripes));
  for(const existing of [clock,devil,stripe,fork,twist,swing,spindle]){
    const k=fingerprint(existing);
    assert.notEqual(fingerprint(block),k);
    assert.notEqual(fingerprint(stripes),k);
  }
  const all=[BigInt(bicubeStates),bandagedStatistics().positions,devilsBandageStatistics().positions,
    fusedClockStatistics().positions,fusedForkStatistics().positions,fusedTwistStatistics().positions,
    fusedSwingStatistics().positions,fusedSpindleStatistics().positions,
    fusedBlockStatistics().positions,fusedStripesStatistics().positions];
  assert.equal(new Set(all).size,all.length);
});
test('state-only replay works through deep legal scrambles',()=>{
  for(const [m,name,statistics,solve] of cases){
    for(const [seed,n] of [[1,1],[923,18],[7634,30],[24,95],[14,170],[2737,400],[43355,1000]]){
      const state=m.createState();
      for(const move of m.scramble(state,n,rng(seed)))assert.ok(m.turn(state,move));
      const imported=m.fromState(JSON.parse(JSON.stringify(Array.from(state))));
      const plan=solve(imported);assert.deepEqual(imported,state);
      assert.ok(plan.length<=statistics().upperBound);
      for(const move of plan)assert.ok(m.turn(imported,move));
      assert.ok(m.isSolved(imported));
      console.log(`Fused ${name} seed ${seed}, ${n} scramble turns: ${plan.length} verified turns`);
    }
  }
});
test('malformed and unreachable imports cannot jump to solved',()=>{
  for(const [m,,,solve] of cases){
    assert.throws(()=>m.fromState(Array(54).fill(1)),RangeError);
    const illegal=m.moves.find(move=>!m.canTurn(m.createState(),move));
    assert.throws(()=>solve(m.inversePermutation(illegal.map)),/not reachable|unreachable/i);
  }
});
