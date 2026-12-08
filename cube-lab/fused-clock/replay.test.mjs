import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bandages,createState,fromState,inverseMove,isSolved,legalMoves,moves,scramble,turn,
  bandagePose,poseKey,canTurnPose,composePermutation,inversePermutation,
} from './model.mjs';
import {fusedClockStatistics,solveFusedClock} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('pCubes block layout and starting legal turns',()=>{
  assert.deepEqual(bandages.map(b=>b.length),[7,2,2,2]); // The eighth member is the invisible core.
  assert.equal(new Set(bandages.flat().map(p=>p.join(','))).size,13);
  const state=createState(),home=state.slice();
  assert.deepEqual([...new Set(legalMoves(state).map(m=>m.face))],['U','B']);
  for(const bad of ['D','R','L','F'])assert.equal(turn(state,bad),false);
  assert.deepEqual(state,home);
  assert.ok(turn(state,'U'));
  assert.deepEqual(solveFusedClock([...state]).map(m=>m.label),["U'"]);
  assert.ok(turn(state,"U'"));
  assert.ok(isSolved(state));
});

test('exhaustive bandage-pose graph, invertible legal actions, and fixed core',()=>{
  const home=createState(),nodes=new Map([[poseKey(bandagePose(home)),home]]);
  let exposedL=false;
  for(const node of nodes.values())for(const m of moves){
    const pose=bandagePose(node);
    if(!canTurnPose(pose,m))continue;
    assert.ok(['B','U','L'].includes(m.face));
    exposedL||=m.face==='L';
    const next=composePermutation(node,m.map), after=bandagePose(next);
    assert.deepEqual(after[0],bandagePose(home)[0]);
    assert.ok(canTurnPose(after,inverseMove(m)));
    assert.deepEqual(composePermutation(next,inverseMove(m).map),node);
    const key=poseKey(after);if(!nodes.has(key))nodes.set(key,next);
  }
  assert.ok(exposedL,'L becomes legal at some poses');
  assert.equal(nodes.size,50);
});

test('state-only deep scrambles replay legally',()=>{
  const stats=fusedClockStatistics();
  assert.equal(stats.poses,50);
  assert.equal(stats.fiberSize,21_163_161_600n);
  assert.equal(stats.positions,1_058_158_080_000n);
  assert.ok(stats.upperBound<=1900);
  for(const [seed,n] of [[1,2],[7,18],[12,30],[1248,65],[4,100],[3004,150]]){
    const state=createState(), scrambled=scramble(state,n,rng(seed));
    for(const m of scrambled)assert.ok(turn(state,m));
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))));
    const solution=solveFusedClock(imported);
    assert.deepEqual(imported,state);
    assert.ok(solution.length<=stats.upperBound);
    for(const m of solution)assert.ok(turn(imported,m));
    assert.ok(isSolved(imported));
    console.log(`Fused Clock seed ${seed}, ${n} scramble turns: ${solution.length} verified turns`);
  }
});

test('rejects malformed and unreachable imports',()=>{
  assert.throws(()=>fromState(Array(54).fill(1)),RangeError);
  const move=moves.find(m=>m.label==='R'), impossible=fromState(inversePermutation(move.map));
  assert.throws(()=>solveFusedClock(impossible),/not reachable/i);
});
