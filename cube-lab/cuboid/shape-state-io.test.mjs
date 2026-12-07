import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CompactShape } from './compact-shape.mjs';
import {
  exportShapeState, readShapeState, readShapeFile, maxShapeFileBytes,
  isShapeWorkerSnapshot, shapeWorkerSnapshot, restoreShapeWorkerSnapshot,
} from './shape-state-io.mjs';

const rng = seed => () => ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;
function scramble(state,n,seed) {
  const moves=[];
  for(const input of state.scramble(rng(seed),n)){
    const move=state.levelMoves(input);assert.ok(state.turn(move));moves.push(move);
  }
  return moves;
}
const reverse = move => ({ ...move,direction:-move.direction });

test('local packed JSON and editable pose JSON preserve exact positions, sticker orientations, skin and legal moves',()=>{
  for(const dimensions of [[1,4,7],[3,3,5],[10,11,12],[22,23,24]]){
    const state=new CompactShape(dimensions);
    const home=state.bounds();
    if(dimensions[1]===23){
      assert.ok(state.turn({axis:1,layer:22,direction:1}));
      assert.notDeepEqual(state.bounds(),home);
    }
    scramble(state,32,dimensions[2]);
    for(const json of [exportShapeState(state),JSON.stringify(state.snapshot())]){
      const fresh=readShapeState(json);
      assert.deepEqual(fresh.snapshot(),state.snapshot());
      assert.deepEqual(fresh.bounds(),state.bounds());
      assert.equal(fresh.solved,state.solved);
      const skin=[];
      fresh.forSurface(null,0,(id,mask)=>skin.push([id,mask]));
      assert.equal(skin.length,state.skin.size);
      for(const [id,mask] of skin)assert.equal(mask,state.exposed[id]);
      const moves=scramble(fresh,20,31);
      for(const move of moves.reverse())assert.ok(fresh.turn(reverse(move)));
      assert.deepEqual(fresh.snapshot(),state.snapshot());
      const envelope=JSON.parse(exportShapeState(fresh));
      assert.deepEqual(Object.keys(envelope).sort(),['dimensions','encoding','format','poses','version']);
      assert.equal(envelope.poses.length,12*state.pieceCount);
    }
  }
});

test('history-free transferable worker packet leaves live browser buffers intact',()=>{
  const state=new CompactShape([22,23,24]), moves=scramble(state,45,32);
  const {data,transfer}=shapeWorkerSnapshot(state);
  assert.ok(isShapeWorkerSnapshot(data));
  assert.deepEqual(Object.keys(data).sort(),['dimensions','format','paint','positions']);
  const clone=structuredClone(data,{transfer});
  assert.ok(transfer.every(buffer=>buffer.byteLength===0));
  assert.ok(state.positions.every(axis=>axis.length===state.pieceCount));
  const workerPose=restoreShapeWorkerSnapshot(clone);
  assert.deepEqual(workerPose.snapshot(),state.snapshot());
  for(const move of moves.reverse())assert.ok(workerPose.turn(reverse(move)));
  assert.equal(workerPose.solved,true);
  assert.equal(state.solved,false);
});

test('reject malformed, overlarge, overlapping, parity-inconsistent, and reflected poses',async()=>{
  let readCalled=false;
  await assert.rejects(()=>readShapeFile({size:maxShapeFileBytes+1,text(){
    readCalled=true;return '';
  }}),/32 MiB/);
  assert.equal(readCalled,false);
  assert.throws(()=>readShapeState('{'),/valid JSON/);
  assert.throws(()=>readShapeState('[]'),/state object/);
  const snapshot=()=>new CompactShape([4,5,6]).snapshot();
  const overlap=snapshot();overlap.pieces[1].position=overlap.pieces[0].position;
  assert.throws(()=>readShapeState(JSON.stringify(overlap)),/same cuboid slot/);
  const parity=snapshot();parity.pieces[1].position[0]++;
  assert.throws(()=>readShapeState(JSON.stringify(parity)),/aligned/);
  const twist=snapshot();
  [twist.pieces[0].stickers[1],twist.pieces[0].stickers[3]]=[twist.pieces[0].stickers[3],twist.pieces[0].stickers[1]];
  assert.throws(()=>readShapeState(JSON.stringify(twist)),/impossible.*orientation/);
  const badColor=snapshot();badColor.pieces[1].stickers[0]=6;
  assert.throws(()=>readShapeState(JSON.stringify(badColor)),/Invalid sticker color/);
  const withHistory=snapshot();withHistory.moves=[{axis:0,layer:0,direction:1}];
  assert.throws(()=>readShapeState(JSON.stringify(withHistory)),/no move history/);
  const file=JSON.parse(exportShapeState(new CompactShape([4,5,6])));
  assert.throws(()=>readShapeState(JSON.stringify({...file,poses:file.poses.slice(0,-1)})),/incomplete/);
  assert.throws(()=>readShapeState(JSON.stringify({...file,version:2})),/Unsupported/);
  const portable=shapeWorkerSnapshot(new CompactShape([4,5,6])).data;
  assert.throws(()=>restoreShapeWorkerSnapshot({...portable,paint:portable.paint.slice(1)}),/buffer sizes/);
  assert.throws(()=>restoreShapeWorkerSnapshot({...portable,moves:[]}),/transfer format/);
  assert.throws(()=>readShapeState(JSON.stringify({dimensions:[500,501,502],pieces:[]})),/estimated memory/);
});

test('empty internal cubie identities are exact after a 98×99×100 local state round trip',()=>{
  const original=new CompactShape([98,99,100]);
  scramble(original,39,2026);
  const t=performance.now(), json=exportShapeState(original);
  assert.ok(json.length<maxShapeFileBytes);
  const restored=readShapeState(json);
  assert.deepEqual(restored.paint,original.paint);
  for(let axis=0;axis<3;axis++)assert.deepEqual(restored.positions[axis],original.positions[axis]);
  assert.equal(restored.unsolved,original.unsolved);
  assert.deepEqual(restored.bounds(),original.bounds());
  console.log('Exact 98×99×100 local round trip:',Math.round(performance.now()-t),'ms; JSON chars:',json.length);
});
