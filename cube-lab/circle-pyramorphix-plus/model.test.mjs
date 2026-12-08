import test from 'node:test';
import assert from 'node:assert/strict';
import {canTurn, home, moves, pieces, scramble, shapeKey, solved, turn} from './model.mjs';
import {solve} from './solver.mjs';
test('reconstructs corner subdivisions and both distinct cut families',()=>{
  assert.equal(pieces.length,36);
  const start=home();
  assert.equal(moves.filter((_,i)=>canTurn(start,i)).length,26);
  assert.equal(moves[0].axis,0);
  assert.notEqual(shapeKey(start),shapeKey(turn(start,0)));
  assert.equal(shapeKey(start),shapeKey(turn(start,18)));
});
test('every legal move is reversible on all 70 bandaging signatures',()=>{
  const initial=home(), states=[initial], seen=new Set([shapeKey(initial)]);
  let blocked=0;
  for(const state of states) for(let i=0;i<moves.length;i++){
    const next=turn(state,i);
    if(!next) {blocked++;continue;}
    assert.deepEqual(turn(next,moves[i].inverse),state);
    const key=shapeKey(next);
    if(!seen.has(key)) {seen.add(key);states.push(next);}
  }
  assert.equal(seen.size,70);
  assert.ok(blocked>0);
});
test('solves from serialized piece poses without history, including deep scrambles',()=>{
  let seed=426;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const length of [1,2,4,9,15,25,35,55,100,200]) {
    const state=scramble(home(),length,random).reduce(turn,home());
    const solution=solve(JSON.parse(JSON.stringify(state)));
    assert.ok(solved(solution.reduce(turn,state)));
    if(length<5)assert.ok(solution.length<=length);
  }
  assert.throws(()=>solve([99]),/invalid/i);
});
