import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bandages,bandagePose,canTurn,canTurnPose,centerFrame,composePermutation,createState,
  faceMoves,fromState,inverseMove,inversePermutation,isCanonical,isSolved,legalMoves,moves,poseKey,reframe,scramble,turn,
} from './model.mjs';
import {devilsBandageStatistics,solveDevilsBandage} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('five center–edge dominoes from the official archive and a single initial face',()=>{
  assert.equal(new Set(bandages.flat().map(p=>p.join(','))).size,10);
  for(const pieces of bandages)assert.deepEqual(pieces.map(p=>p.filter(Boolean).length).sort(),[1,2]);
  const state=createState();
  assert.deepEqual(legalMoves(state).map(m=>m.label),['B',"B'",'B2']);
  assert.equal(turn(state,'L'),false);
  assert.deepEqual(state,createState());
});

test('all 384 normalized poses and literal middle-slice factorization',()=>{
  const home=createState(),nodes=new Map([[poseKey(bandagePose(home)),home]]);
  const middleTotals=[0,0,0],faces=new Set();
  for(const forward of nodes.values()){
    const pose=bandagePose(forward);
    for(const m of faceMoves){
      if(!canTurnPose(pose,m))continue;
      const next=composePermutation(forward,m.map),after=bandagePose(next);
      assert.ok(canTurnPose(after,inverseMove(m)));
      faces.add(m.face);
      const k=poseKey(after);if(!nodes.has(k))nodes.set(k,next);
    }
    for(const m of moves.filter(m=>m.side===0&&m.turns===1)){
      const a=inversePermutation(forward),b=a.slice();
      const opps=faceMoves.filter(f=>f.axis===m.axis&&(f.quarter+m.quarter)%4===0);
      assert.equal(opps.length,2);
      const allowed=canTurn(a,m);
      assert.equal(allowed,opps.every(move=>canTurn(a,move)));
      if(!allowed)continue;
      middleTotals[m.axis]++;
      assert.ok(turn(a,m));
      for(const f of opps)assert.ok(turn(b,f));
      assert.deepEqual(reframe(a,centerFrame(a)),b);
      assert.ok(turn(a,inverseMove(m)));
      assert.deepEqual(a,inversePermutation(forward));
    }
  }
  assert.equal(nodes.size,384);
  assert.deepEqual([...faces].sort(),['B','D','F','R','U']);
  assert.deepEqual(middleTotals,[0,64,64]);
});
test('pure piece catalogs yield complete state counts and deep history-free replay',()=>{
  const stats=devilsBandageStatistics();
  assert.deepEqual(stats,{
    poses:384,loops:666,cornerCycles:3024,edgeCycles:560,
    fiberSize:7_110_822_297_600n,positions:2_730_555_762_278_400n,upperBound:1527,
  });
  let slices=0;
  for(const [seed,count] of [[122,1],[33,20],[516,80],[622,150],[2359,250],[64901,500],[223136,1000]]){
    const state=createState(),word=scramble(state,count,rng(seed));
    for(const m of word){assert.ok(turn(state,m));slices+=Number(!m.side);}
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))));
    const plan=solveDevilsBandage(imported);
    assert.deepEqual(imported,state);
    assert.ok(plan.length<=stats.upperBound);
    for(const m of plan)assert.ok(turn(imported,m));
    assert.ok(isSolved(imported));
    console.log(`Devil’s Bandage seed ${seed}, ${count} scramble turns: ${plan.length} verified turns`);
  }
  assert.ok(slices>100);
});
test('invalid imports and manually fabricated forbidden placements are rejected',()=>{
  const wrong=createState();
  const illegal=moves.find(m=>m.label==='L');
  assert.ok(isCanonical(wrong));
  assert.throws(()=>solveDevilsBandage(inversePermutation(illegal.map)),/not reachable|unreachable/i);
  assert.throws(()=>fromState(Array(54).fill(2)),/invalid/i);
});
