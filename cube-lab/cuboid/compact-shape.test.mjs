import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShapeCuboid } from './model.mjs';
import { CompactShape, shapeCapacity } from './compact-shape.mjs';
import { solveCuboid } from './solver.mjs';
import { pickShape } from './shape-renderer.mjs';

const randomFor = seed => () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 2**32;
const reverse = move => ({...move,direction:-move.direction});

function assertSkin(model) {
  const p=model.positions;
  let checked=0;
  for(let id=0;id<model.pieceCount;id++){
    const point=p.map(axis=>axis[id]);
    assert.equal(model.occupant(...point),id);
    let expected=0;
    for(let side=0;side<6;side++){
      const near=point.slice();
      near[side>>1]+=side%2?-2:2;
      if(model.occupant(...near)<0)expected|=1<<side;
    }
    assert.equal(model.exposed[id],expected);
    assert.equal(model.skin.has(id),Boolean(expected));
    if(expected)checked++;
  }
  assert.equal(model.skin.size,checked);
}

test('compact pose and colors agree exactly with the prior puzzle on all parity patterns',()=>{
  for(const dimensions of [[1,1,1],[1,2,3],[1,4,7],[2,2,3],[3,3,5],[3,4,5],[4,5,6],[6,8,10],[7,9,11]]){
    const fast=new CompactShape(dimensions),old=new ShapeCuboid(dimensions),random=randomFor(312);
    const sequence=[];
    for(let i=0;i<70;i++){
      const move=fast.levelMoves(fast.scramble(random,1)[0]);
      for(let a=0;a<3;a++){
        assert.deepEqual(fast.levels(a),old.levels(a));
        assert.equal(fast.factor(a),old.factor(a));
      }
      assert.equal(fast.turn(move),old.turn(move));
      assert.equal(JSON.stringify(fast.snapshot().pieces), JSON.stringify(old.pieces));
      assert.equal(fast.solved,old.solved);
      assertSkin(fast);
      sequence.push(move);
    }
    for(const move of sequence.reverse())assert.ok(fast.turn(reverse(move)));
    assert.ok(fast.solved);
  }
});

test('asymmetric 13–100 orders retain real shape shifts, exact independent one-turn solves and replay',()=>{
  for(const [dimensions,a] of [[[9,9,13],0],[[10,11,12],1],[[22,23,24],1],[[48,49,50],1],[[98,99,100],1]]){
    const state=new CompactShape(dimensions), home=state.bounds();
    const count=state.levels(a).length, turn={axis:a,layer:count-1,direction:1};
    assert.equal(state.factor(a),1);
    assert.ok(state.turn(turn));
    assert.notDeepEqual(state.bounds(),home);
    assert.ok(state.levels((a+1)%3).length>0);
    const plan=state.oneTurnSolution();
    assert.ok(plan?.length===1);
    assert.equal(state.solved,false);
    assert.ok(state.turn(plan[0]));
    assert.ok(state.solved);
    assert.deepEqual(state.bounds(),home);
    const seq=[];
    const start=performance.now();
    for(const token of state.scramble(randomFor(dimensions[2]),45)){
      const move=state.levelMoves(token);
      assert.ok(state.turn(move));
      seq.push(move);
    }
    assert.equal(state.solved,false);
    for(const move of seq.reverse())assert.ok(state.turn(reverse(move)));
    assert.ok(state.solved);
    assert.deepEqual(state.bounds(),home);
    if(dimensions[2] <= 24)assertSkin(state);
    console.log(dimensions.join('×'), '45-turn exact inverse verified in',Math.round(performance.now()-start),'ms');
  }
  assert.throws(()=>shapeCapacity([500,501,502]),/memory/);
  assert.throws(()=>shapeCapacity([Number.MAX_SAFE_INTEGER,1,1]),/memory/);
  assert.throws(()=>shapeCapacity([7,8,0]),/positive whole/);
});

test('compact snapshot interoperates with the preserved state-only deep solver',async()=>{
  const state=new CompactShape([3,3,5]);
  for(const move of state.scramble(randomFor(2026),15))assert.ok(state.turn(move));
  const result=await solveCuboid(state.snapshot(),{milliseconds:20000,exactFallback:false});
  assert.equal(result.status,'solved',result.message);
  for(const move of result.moves)assert.ok(state.turn(move));
  assert.ok(state.solved);
});

test('shape ray selects actual painted entry faces and respects silhouette',()=>{
  const state=new CompactShape([98,99,100]);
  const ray=(x,y)=>[-1,x,y];
  const eye=[140,0,0];
  assert.equal(pickShape(state,{eye,ray},0,0)?.id,0);
  assert.equal(pickShape(state,{eye,ray},1,1),undefined);
  state.turn({axis:1,layer:98,direction:1});
  assert.equal(pickShape(state,{eye,ray},0,0)?.id,0);
  const paintedCorner=pickShape(state,{eye:[140,49,0],ray},0,0);
  assert.equal(paintedCorner?.id,0);
  assert.equal(paintedCorner?.piece.position[0],99);
});

test('batched turns rebuild the same exact exposed surface on demand',()=>{
  const batch = new CompactShape([22,23,24]), incremental = new CompactShape([22,23,24]);
  const tokens = batch.scramble(randomFor(42), 40);
  for(const move of tokens) {
    assert.ok(batch.turn(move,true));
    assert.ok(incremental.turn(move));
  }
  assert.equal(batch.surfaceDirty,true);
  let surfaces=0;
  batch.forSurface(null,0,(_id,mask)=>{ assert.ok(mask); surfaces++; });
  assert.equal(batch.surfaceDirty,false);
  assert.equal(surfaces,incremental.skin.size);
  assert.deepEqual(batch.exposed,incremental.exposed);
  assert.deepEqual(batch.snapshot(),incremental.snapshot());
});
