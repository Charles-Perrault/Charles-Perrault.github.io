import test from 'node:test';
import assert from 'node:assert/strict';
import {solved,scramble,turn,moves,layer,fromState,isSolved,pieces} from './model.mjs';
import {movePermutations,prepareSolver,solve} from './solver.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('all 28 signed detents form total inverse-paired actions on 144 oriented points',()=>{
  const maps=movePermutations();
  assert.equal(maps.length,28);
  for(const [i,m] of maps.entries()){
    assert.equal(m.length,144);
    assert.equal(new Set(m).size,144);
    assert.ok(m.every((to,from)=>maps[i^1][to]===from));
  }
});

test('constructive group solver replays fresh imported states with no move history',()=>{
  assert.deepEqual(solve(solved),[]);
  assert.equal(solve(turn(solved,moves[12])).length,1);
  const table=prepareSolver();
  assert.equal(table.requestedBaseLength,52);
  for(const [seed,length] of [[12345,5],[6,20],[33,35],[444,70],[9944,100]]){
    const state=fromState(JSON.parse(JSON.stringify(scramble(solved,length,rng(seed)).reduce(turn,solved))));
    const word=solve(state);
    if(length<=6)assert.ok(word.length<=length);
    const result=word.reduce((p,m)=>{assert.ok(layer(p,m.axis));const next=turn(p,m);assert.ok(next);return next;},state);
    assert.ok(isSolved(result));
    console.log(`Dreidel import seed ${seed}, ${length} scramble turns: ${word.length} replay turns`);
  }
});

test('rejects a fabricated independent single-piece turn',()=>{
  const state=fromState(solved), target=turn(solved,moves[8]);
  const id=layer(solved,moves[8].axis).find(i=>pieces[i].colored.length>1);
  state.poses[id]=target.poses[id];
  assert.throws(()=>solve(state),{name:'SolverUnreachableError'});
});
