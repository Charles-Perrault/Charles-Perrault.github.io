import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CompactShape} from './compact-shape.mjs';
import {restoreShapeWorkerSnapshot,shapeWorkerSnapshot} from './shape-state-io.mjs';
import {planCuboidSnapshot} from './solver-worker.mjs';
import {verifyStableShapeTurns} from './verify-virtual-shape.mjs';
import {decodeCuboidTurn} from './mixed-orbit-solver.mjs';

const randomFor=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
function shapeKey(model){
  return Array.from(model.grid,(at,i)=>at?i:-1).filter(i=>i>=0).join(',');
}
test('fast physical verification agrees with the reference model on every dynamic slice index',()=>{
  for(const dims of [[2,3,4],[10,11,12],[11,12,13],[9,11,13],[20,22,24],[12,9,8],[11,10,12]])
    for(let seed=1;seed<=8;seed++){
      const p=new CompactShape(dims), undo=[];
      for(const next of p.scramble(randomFor(seed),155)){
        const move=p.levelMoves(next), pos=p.levels(move.axis)[move.layer];
        assert.ok(p.turn(move,true));
        undo.push({move:{...move,direction:-move.direction},code:((pos&65535)<<3)|(move.axis<<1)|Number(move.direction>0)});
      }
      const verified=[];
      undo.reverse();
      verifyStableShapeTurns(p,Uint32Array.from(undo,m=>m.code),[0,1,2],move=>verified.push(move));
      assert.deepEqual(verified,undo.map(move=>move.move));
      for(const move of verified)assert.ok(p.turn(move,true));
      assert.ok(p.solved);
    }
});

async function check(dimensions,seed,length){
  const source=new CompactShape(dimensions), home=shapeKey(source);
  for(const m of source.scramble(randomFor(seed),length))assert.ok(source.turn(m,true));
  assert.notEqual(shapeKey(source),home,'genuine shape change');
  const {data,transfer}=shapeWorkerSnapshot(source);
  const imported=structuredClone(data,{transfer});
  const independent=restoreShapeWorkerSnapshot(imported), start=performance.now();
  const outcome=await planCuboidSnapshot(imported);
  assert.equal(outcome.status,'solved',outcome.message);
  assert.ok(outcome.packedMoves.length>1&&outcome.packedMoves.length<300000);
  const planned=Math.round(performance.now()-start);
  for(const code of outcome.packedMoves)assert.ok(independent.turn(decodeCuboidTurn(code),true));
  assert.deepEqual(independent.snapshot(),new CompactShape(dimensions).snapshot());
  console.log({dimensions,seed,length,turns:outcome.packedMoves.length,planned});
}

test('all-odd and all-even high Cuboids solve arbitrary fresh dynamically cut snapshots', async()=>{
  await check([9,11,13],92341,150);
  await check([10,10,12],8275,160);
  await check([20,22,24],8917,180);
});

test('individually rigid same-parity imports can still violate local permutation or shared centerline law',async()=>{
  const state=new CompactShape([9,11,13]).snapshot();
  function transpose(draft,a,b){
    const u=draft.pieces.find(p=>p.position.join()===a),v=draft.pieces.find(p=>p.position.join()===b);
    assert.ok(u.stickers.every(v=>v===-1)&&v.stickers.every(v=>v===-1));
    [u.position,v.position]=[v.position,u.position];
  }
  const local=structuredClone(state);
  transpose(local,'2,4,6','2,-6,4');
  const parity=await planCuboidSnapshot(local);
  assert.equal(parity.status,'invalid');
  assert.match(parity.message,/orbit|parity/);
  const centers=structuredClone(state);
  transpose(centers,'2,0,0','0,2,0');
  const center=await planCuboidSnapshot(centers);
  assert.equal(center.status,'invalid');
  assert.match(center.message,/centerlines/);
});
