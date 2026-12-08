import assert from 'node:assert/strict';
import {createPuzzle} from './model.mjs';
const comet=createPuzzle('classic'),plus=createPuzzle('plus');
assert.equal(comet.axes.length,6);
assert.equal(plus.axes.length,4);
assert.equal(plus.pieces.length,19);
for(const puzzle of [comet,plus]){
  for(const axis of puzzle.axes.keys()) {
    const start=puzzle.home();
    const next=puzzle.turn(start,axis);
    assert.ok(next);
    assert.notDeepEqual(puzzle.snapshot(next),puzzle.snapshot(start));
    assert.deepEqual(puzzle.snapshot(puzzle.turn(next,axis)),puzzle.snapshot(start));
  }
}

const {compile,solveComet}=await import('./solver.mjs');
assert.deepEqual(plus.stageCounts,[9,13,17,19]);
assert.equal(comet.pieces.length,16);
for(const [variant,count] of [['classic',58982400n],['plus',101606400n]]){
  const {puzzle,size}=compile(variant);
  assert.equal(size,count);
  assert.deepEqual(solveComet(variant,puzzle.snapshot(puzzle.home())),[]);
  let longest=0;
  for(let seed=1;seed<=32;seed++){
    let t=seed;
    const random=n=>Math.floor((t=(Math.imul(1664525,t)+1013904223)>>>0)/4294967296*n);
    let state=puzzle.home();
    for(let j=0;j<200;j++){
      const move=random(puzzle.axes.length), map=puzzle.moves[move], before=puzzle.snapshot(state);
      assert.equal(puzzle.axes.every((_,i)=>Boolean(puzzle.capture(state,i))),true);
      state=puzzle.turn(state,move);
      if(j%50===0)assert.deepEqual(puzzle.snapshot(state),before.map(i=>map[i]));
    }
    const payload=JSON.parse(JSON.stringify(puzzle.snapshot(state)));
    assert.deepEqual(puzzle.snapshot(puzzle.decode(payload)),payload);
    const solution=solveComet(variant,payload);
    for(const move of solution){state=puzzle.turn(state,move);assert.ok(state);}
    assert.ok(puzzle.solved(state));
    longest=Math.max(longest,solution.length);
  }
  const bad=puzzle.snapshot(puzzle.home());
  [bad[0],bad[1]]=[bad[1],bad[0]];
  assert.throws(()=>solveComet(variant,bad),/signed piece position|outside the Floppy Comet move group/i);
  console.log(variant,String(size)+' tagged states; 32 imported 200-turn scrambles fully replayed; longest plan '+longest+'.');
}
