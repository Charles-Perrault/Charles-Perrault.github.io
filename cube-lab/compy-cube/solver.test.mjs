import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CompyCube, corners, contains, faces, moves } from './model.mjs';
import { rotateDinoVector } from '../dino-cube/model.mjs';
import { solveCompy, tipRouting } from './solver.mjs';

test('shallow cuts expose a fixed center and 4 edge plus 4 cap stickers per face',()=>{
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const stickers=faces.filter(s=>s.normal[axis]===sign);
    assert.equal(stickers.length,9);
    assert.equal(stickers.filter(x=>x.kind==='center').length,1);
    assert.equal(stickers.filter(x=>x.kind==='tip').length,4);
    assert.equal(stickers.filter(x=>x.kind==='edge').length,4);
  }
  assert.equal(corners.length,8);
  for(const corner of corners.keys()){
    const affected=faces.filter(x=>contains(corner,x));
    assert.equal(affected.length,9);
  }
});

test('turns match exterior geometry, leave the colored core fixed and have order three',()=>{
  const center=(p)=>p[0].map((_,d)=>p.reduce((v,a)=>v+a[d],0)/p.length);
  for(const move of moves){
    const model=new CompyCube(), before=model.faces;
    assert.ok(model.turn(move));
    const after=model.faces;
    for(const a of before){
      const point=center(a.vertices);
      const dest=contains(move.corner,a)?rotateDinoVector(point,move.corner,move.direction):point;
      const b=after.find(f=>Math.hypot(...center(f.vertices).map((v,i)=>v-dest[i]))<1e-8);
      assert.ok(b);assert.equal(b.color,a.color);
    }
    model.turn(move);model.turn(move);
    assert.ok(model.solved);
  }
});

test('a pure tip scramble has solved Dino edges but is not solved Compy',()=>{
  const {macros,prev,encode}=tipRouting();
  assert.equal(prev.filter(x=>x>=0).length,3**8);
  const c=new CompyCube(undefined,[1,0,0,0,0,0,0,0]);
  assert.ok(c.edges.solved);assert.ok(!c.solved);
  const solution=solveCompy(c.snapshot());
  assert.ok(solution.length>0);
  assert.ok(solution.every(m=>c.turn(m)));
  assert.equal(encode(c.twists),0);
  assert.ok(c.solved);
  for(const {word} of macros){
    const d=new CompyCube();
    word.forEach(m=>d.turn(m));
    assert.ok(d.edges.canonical);assert.ok(!d.solved);
  }
});

test('state-only solver recovers 100 serialized 55-move scrambles',()=>{
  let seed=124534;
  const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
  const lengths=[];
  for(let i=0;i<100;i++){
    const c=new CompyCube();
    c.scramble(random,55).forEach(m=>c.turn(m));
    const state=JSON.parse(JSON.stringify(c.snapshot()));
    const seq=solveCompy(state);
    const e=new CompyCube(state.permutation,state.twists);
    assert.ok(seq.every(m=>e.turn(m)));assert.ok(e.solved);
    lengths.push(seq.length);
  }
  assert.ok(Math.max(...lengths)<=100);
});

test('malformed moves are rejected without changing the puzzle',()=>{
  const c=new CompyCube(), before=c.snapshot();
  for(const m of [{corner:8,direction:1},{corner:0,direction:0},{corner:1.5,direction:-1},null])assert.equal(c.turn(m),false);
  assert.deepEqual(c.snapshot(),before);
  assert.throws(()=>solveCompy({permutation:before.permutation,twists:Array(8).fill(3)}),RangeError);
});
