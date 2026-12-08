import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moves,moving,pieces,poseVector,scramble,solved,turn,validState} from './model.mjs';
import {solve} from './solver.mjs';
test('an empty face cannot turn, but moves into its lattice cells make them turnable',()=>{
 const initial=home(), lower=moves.findIndex(move=>move.axisId===2&&move.layer===-1&&move.quarter);
 const right=moves.findIndex(move=>move.axisId===0&&move.layer===1&&move.quarter);
 assert.equal(pieces.length,18);assert.equal(moves.length,27);
 assert.equal(moving(initial,lower),null);
 const next=turn(initial,right);
 assert.ok(next.some((pose,i)=>poseVector(pieces[i].center,pose)[2]===-1));
 assert.ok(moving(next,lower));
 assert.deepEqual(turn(next,moves[right].inverse),initial);
 assert.equal(solve(next).length,1);
});
test('deep exact imported poses and scattered holes solve without ghost-only turns',()=>{
 for(const [seed,n] of [[326,40],[741,75],[8188,100],[974,135],[7389,180],[818,200],[6645,250]]){
  let s=seed;
  const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const state=scramble(home(),n,random).reduce(turn,home()), decoded=JSON.parse(JSON.stringify(state));
  assert.ok(validState(decoded));
  const path=solve(decoded);
  assert.ok(path.length);
  assert.ok(solved(path.reduce((current,move)=>{
    const next=turn(current,move);assert.ok(next);return next;
  },decoded)));
 }
 assert.throws(()=>solve([99]),/invalid/i);
});
