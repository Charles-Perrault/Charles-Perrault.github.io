import test from 'node:test';
import assert from 'node:assert/strict';
import { angleDelta, axes, available, homePacked, invert, jumbleAngle, load, pieces, scramble, snapshot, solvedPacked, turnPacked } from './model.mjs';
import { solve } from './solver.mjs';
test('the archived rotor axes and physical jumble detents are represented',()=>{
  assert.equal(pieces.length,22);
  assert.equal(axes.length,2);
  assert.ok(Math.abs(axes[0].reduce((d,x,i)=>d+x*axes[1][i],0)-0.5)<1e-12);
  assert.ok(Math.abs(angleDelta(0,2)-jumbleAngle)<1e-12);
  const initial=homePacked(), after=turnPacked(initial,{axis:0,to:3});
  assert.ok(after);
  assert.equal(turnPacked(after,{axis:1,to:1}),null);
  assert.deepEqual(turnPacked(after,{axis:0,to:0}),initial);
});
test('deep legal scrambles and opposite rotations restore exact rigid poses',()=>{
  let seed=0xda15;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let run=0;run<45;run++){
    const initial=homePacked(), moves=scramble(initial,15+run*4,rand);
    assert.equal(moves.length,15+run*4);
    const state=moves.reduce((current,move)=>{
      const next=turnPacked(current,move);
      assert.ok(next);
      assert.deepEqual(turnPacked(next,invert(current,move)),current);
      assert.ok(available(next).length>0);
      return next;
    },initial);
    assert.ok(!solvedPacked(state));
    const solution=solve(JSON.parse(JSON.stringify(snapshot(state))));
    assert.ok(solvedPacked(solution.reduce(turnPacked,state)));
  }
});
test('rejects invalid and reflected imported piece frames',()=>{
  assert.throws(()=>load({rotor:[2,0],pieces:[]}),/invalid/i);
  const snap=snapshot(homePacked());
  snap.pieces[0][1]='-1';
  assert.throws(()=>load(snap),/invalid/i);
});
