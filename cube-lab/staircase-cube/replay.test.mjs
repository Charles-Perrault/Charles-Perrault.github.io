import test from 'node:test';
import assert from 'node:assert/strict';
import {variants} from './geometry.mjs';
import {octants,moves,inverse,turn,affected,isSolved,createState,carrierId,orientations,transform,fromState,scramble} from './model.mjs';
import {solve} from './solver.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const signature=(variant,state)=>variant.carriers.flatMap((faces,i)=>faces.flatMap(f=>f.body.map(v=>transform(v,orientations[state[i]]).map(x=>Math.round(x*1e6)).join(',')))).sort().join(';');

test('archives produce different shells on the same eight-carrier mechanism',()=>{
  assert.equal(orientations.length,24);
  assert.deepEqual(Object.values(variants).map(v=>v.cells),[12,20,14]);
  assert.equal(new Set(Object.values(variants).map(v=>signature(v,createState()))).size,3);
  for(const variant of Object.values(variants)){
    assert.equal(variant.carriers.length,8);
    const home=signature(variant,createState());
    assert.ok(moves.some(m=>signature(variant,turn(createState(),m))!==home));
    for(const [id,faces] of variant.carriers.entries())for(const matrix of orientations){
      const target=octants[carrierId(transform(octants[id],matrix))];
      for(const {body} of faces)for(const v of body){
        assert.ok(transform(v,matrix).every((x,i)=>x*target[i]>=-1e-9));
      }
    }
  }
});

test('every face move captures four complete carriers and inverse detents restore shape',()=>{
  for(const m of moves){
    const state=scramble(27,rng(120)).reduce(turn,createState());
    assert.equal(octants.filter((_,id)=>affected(state,id,m)).length,4);
    const rotated=turn(state,m);
    assert.deepEqual(fromState(rotated),rotated);
    assert.deepEqual(turn(rotated,inverse(m)),state);
  }
});
test('arbitrary imported states solve by legal 2×2 moves, with no history',()=>{
  for(const [seed,length] of [[1,1],[92,17],[77,30],[25,40],[9302,60],[827,100],[5924,200]]){
    const state=fromState(JSON.parse(JSON.stringify(Array.from(scramble(length,rng(seed)).reduce(turn,createState())))));
    const plan=solve(state);assert.ok(plan.length<=11);
    const replay=plan.reduce(turn,state);assert.ok(isSolved(replay));
    for(const variant of Object.values(variants)){
      const rotatedHome=createState().fill(replay[0]);
      assert.equal(signature(variant,replay),signature(variant,rotatedHome));
    }
    console.log(`Shape family seed ${seed}, ${length} scramble turns: ${plan.length} verified turns`);
  }
});
test('malformed and single-tip twist imports are rejected',()=>{
  const impossible=createState(), tip=octants[0];
  impossible[0]=orientations.findIndex((m,i)=>i&&transform(tip,m).every((x,j)=>x===tip[j]));
  assert.ok(impossible[0]);
  assert.throws(()=>solve(impossible),/invalid/i);
  assert.throws(()=>fromState([22,24]),RangeError);
});
