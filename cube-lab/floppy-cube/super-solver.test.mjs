import assert from 'node:assert/strict';
import test from 'node:test';
import {home,moves,turn} from './model.mjs';
import {canSuperTurn,classicPose,isFlat,posedPieces,quarterVector,superHome,superInverse,superMoves,superSolved,superTurn} from './super-model.mjs';
import {chooseSuperScramble,solveSuper,superHistogram} from './super-solver.mjs';

test('official Super Floppy matches the complete published optimal face-turn census',()=>{
  const histogram=superHistogram();
  assert.deepEqual(histogram,[1,12,90,536,2341,9616,38855,129156,344505,665560,816480,637848,308120,81568,6016,576]);
  assert.equal(histogram.reduce((a,b)=>a+b),3041280);
});

test('quarter turns move real corners above and below and lock a cornerless side',()=>{
  const up=superTurn(superHome,0);
  const y=posedPieces(up).map(p=>p.position[1]).sort();
  assert.equal(y[0],-1);assert.equal(y.at(-1),1);assert.equal(isFlat(up),false);
  assert.deepEqual(superTurn(up,superInverse(0)),superHome);
  const cornerless=superTurn(superTurn(superHome,3),9);
  assert.equal(canSuperTurn(cornerless,0),false);
  assert.equal(canSuperTurn(cornerless,1),false);
  assert.equal(canSuperTurn(cornerless,2),false);
  assert.throws(()=>superTurn(cornerless,0),/no corner/);
  assert.ok(superSolved(solveSuper(cornerless).reduce(superTurn,cornerless)));
});

test('every rendered cubie position and orientation is rigid through each turn',()=>{
  let state=superHome;
  for(const id of chooseSuperScramble(state,()=>.347,150)){
    const next=superTurn(state,id), {axis,sign,amount}=superMoves[id];
    for(const [i,{position,basis}] of posedPieces(state).entries()){
      const p=posedPieces(next)[i], moving=position[axis]===sign;
      const rot=v=>moving?quarterVector(v,axis,-sign*amount).map(x=>x||0):v.map(x=>x||0);
      assert.deepEqual(p.position,rot(position));
      assert.deepEqual(p.basis.map(v=>v.map(x=>x||0)),basis.map(rot));
    }
    state=next;
  }
});

test('classic renders identically under the existing half-turn model',()=>{
  let original=home, pose=superHome;
  for(const side of [0,1,2,0,3,1,0,2,1,2,3,0]){
    assert.equal(moves[side].label,superMoves[3*side+2].label);
    original=turn(original,side);pose=superTurn(pose,3*side+2);
    assert.deepEqual(classicPose(original),pose);
  }
});

test('500 arbitrary inventory-valid snapshots replay optimally without a history',()=>{
  let seed=31051987;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for(let i=0;i<500;i++){
    const corners=[];
    while(corners.length<4){const p=Math.floor(random()*12);if(!corners.includes(p))corners.push(p);}
    const snapshot={corners,edgeTurns:Math.floor(random()*256)};
    const plan=solveSuper(structuredClone(snapshot));
    assert.ok(plan.length<=15);
    assert.deepEqual(plan.reduce(superTurn,snapshot),superHome);
  }
});
