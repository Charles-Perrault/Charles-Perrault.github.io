import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PictureState } from './cube-display.mjs';
import { Cube, parseMoves } from './cube.mjs';
import { planPictureCenterFinish } from './picture-center-finish.mjs';
import { isPictureSolved } from './picture-equivalence.mjs';
import { solveBlindCentersInPlace } from './solver.mjs';

const groups = [0,1,0,3,0,5];
function withCenterCycle(size, positions) {
  const state=new PictureState(size), cube=new Cube(size);
  solveBlindCentersInPlace(cube, ({moves})=>{ for (const move of moves) state.apply(move); },(f,r,c,slots,layers)=>{
    const current = positions.findIndex(p=>p[0]===f&&p[1]===r&&p[2]===c);
    const [targetFace,targetRow,targetCol]=current<0?[f,r,c]:positions[(current+1)%positions.length];
    return slots.findIndex(([a,b,d])=>a===targetFace&&layers[b]===targetRow&&layers[d]===targetCol);
  });
  return state;
}
test('already visual center swaps are not repaired', () => {
  const state=withCenterCycle(4,[[0,1,1],[2,1,1],[4,1,1]]);
  assert.equal(state.isSolved(),false);
  assert.deepEqual(planPictureCenterFinish(state,groups),[]);
});
test('near-solved center-only states restore visible equivalence legally', () => {
  for (const size of [4,5,6]) for (const selected of [[0,2,3],[3,4,5],[1,2,3],[0,4,5]]) {
    const state=withCenterCycle(size,selected.map((face,i)=>[face,1,i===2?size-2:1]));
    assert.equal(isPictureSolved(state,groups),false);
    const plan=planPictureCenterFinish(state,groups);
    assert.ok(plan?.length>0, 'size '+size+', faces '+selected);
    for (const move of plan) state.apply(move);
    assert.equal(isPictureSolved(state,groups),true);
  }
});
test('an unsolved rim stays on the standard full solver path', () => {
  const state=new PictureState(5); state.apply(parseMoves('R',5)[0]);
  assert.equal(planPictureCenterFinish(state,groups),null);
});
