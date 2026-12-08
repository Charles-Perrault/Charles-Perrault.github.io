import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CompactShape } from './compact-shape.mjs';
import { importMixedCuboidSnapshot, mixedOrbitSupported, solveMixedShapeSnapshot } from './mixed-orbit-solver.mjs';

const randomFor=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
function createImport(dimensions, seed, length){
  const p=new CompactShape(dimensions);
  for(const m of p.scramble(randomFor(seed),length))assert.ok(p.turn(m,true));
  return JSON.parse(JSON.stringify(p.snapshot()));
}
function checkImport(dimensions,seed,length){
  const input=createImport(dimensions,seed,length), original=JSON.stringify(input);
  const p=importMixedCuboidSnapshot(input);
  assert.equal(p.solved,false);
  const result=solveMixedShapeSnapshot(input);
  assert.equal(result.status,'solved',result.message);
  assert.equal(JSON.stringify(input),original,'solver must not mutate import data');
  for(const m of result.moves)assert.ok(p.turn(m,true), 'every move is legal against dynamic slice levels');
  assert.deepEqual(p.snapshot(),new CompactShape(dimensions).snapshot(),'all labeled positions and stickers exactly match home');
}
test('fresh imported cuboid states solve in the normal and both permuted physical frames',()=>{
  for(const dimensions of [[10,11,12],[11,10,12],[12,10,11]]){
    checkImport(dimensions,3773,75);
    checkImport(dimensions,51877,96);
  }
});
test('two different deep imports above 12,000 pieces solve with no history',()=>{
  checkImport([22,23,24],372,111);
  checkImport([24,22,23],9655,135);
});
test('large aspect ratio, equal even axes, and non-equivalent swapped aspect ratios',()=>{
  for(const [dimensions,seed] of [[[6,7,44],223],[[14,9,14],229],[[4,15,22],943],[[24,19,4],249]]){
    checkImport(dimensions,seed,83);
  }
});
test('two-odd cuboids include zero coordinate bands and an oriented centerline',()=>{
  for(const dims of [[3,4,5],[11,12,13],[12,13,11],[13,11,12]])checkImport(dims,52501,97);
});
test('guard distinguishes invalid snapshots from the intentionally unsupported geometry',()=>{
  assert.equal(mixedOrbitSupported([10,11,12]),true);
  for(const dimensions of [[11,11,13],[10,12,14],[1,10,11],[1,12,13]]) {
    assert.equal(mixedOrbitSupported(dimensions),false);
    assert.equal(solveMixedShapeSnapshot({dimensions}).status,'unsupported');
  }
  for (const dimensions of [null,[10,12],[10,-3,12],[10,1.4,12]]) assert.equal(solveMixedShapeSnapshot({dimensions}).status,'invalid');
  const home=new CompactShape([10,11,12]).snapshot();
  for(const mutate of [
    p=>p.pop(),
    p=>{p[0].position=p[1].position.slice();},
    p=>{p[4].stickers[2]=p[4].stickers[3];},
    p=>[p[0].position,p[4].position]=[p[4].position,p[0].position],
    p=>[p[0].stickers[1],p[0].stickers[3]]=[p[0].stickers[3],p[0].stickers[1]],
  ]){
    const state=structuredClone(home);mutate(state.pieces);
    assert.equal(solveMixedShapeSnapshot(state).status,'invalid');
  }
});

test('worker adapter supports a new large shape import without changing rectangular snapshots', async()=>{
  const {planCuboidSnapshot}=await import('./solver-worker.mjs');
  const {Cuboid}=await import('./model.mjs');
  const {shapeWorkerSnapshot}=await import('./shape-state-io.mjs');
  const {decodeCuboidTurn}=await import('./mixed-orbit-solver.mjs');
  const imported=createImport([10,11,12],174,66), draft=importMixedCuboidSnapshot(imported), stages=[];
  const out=await planCuboidSnapshot(imported,(message,fraction)=>stages.push({message,fraction}));
  assert.equal(out.status,'solved');
  for(const m of out.moves)assert.ok(draft.turn(m,true));
  assert.ok(draft.solved);
  assert.equal(stages.at(-1).fraction,1);
  const packedDraft=importMixedCuboidSnapshot(imported);
  const packed=await planCuboidSnapshot(shapeWorkerSnapshot(packedDraft).data);
  assert.ok(packed.packedMoves instanceof Uint32Array);
  for(const code of packed.packedMoves)assert.ok(packedDraft.turn(decodeCuboidTurn(code),true));
  assert.ok(packedDraft.solved);
  const small=new CompactShape([3,3,5]);
  for(const m of small.scramble(randomFor(1441),8))small.turn(m,true);
  const legacy=await planCuboidSnapshot(shapeWorkerSnapshot(small).data);
  assert.ok(legacy.packedMoves instanceof Uint32Array);
  for(const code of legacy.packedMoves)assert.ok(small.turn(decodeCuboidTurn(code),true));
  assert.ok(small.solved);

  const even=new CompactShape([1,32,35]);
  assert.ok(even.turn({axis:0,layer:0,direction:1},true));
  const short=await planCuboidSnapshot(even.snapshot());
  assert.equal(short.status,'solved');assert.equal(short.moves.length,1);
  const packedShort=await planCuboidSnapshot(shapeWorkerSnapshot(even).data);
  assert.equal(packedShort.status,'solved');assert.equal(packedShort.packedMoves.length,1);
  for(const move of packedShort.packedMoves)assert.ok(even.turn(decodeCuboidTurn(move),true));
  assert.ok(even.solved);
  assert.ok(even.turn({axis:0,layer:0,direction:1},true));
  assert.ok(even.turn({axis:1,layer:1,direction:1},true));
  assert.equal(even.oneTurnSolution(),null);
  const more=await planCuboidSnapshot(shapeWorkerSnapshot(even).data);
  assert.equal(more.status,'solved');
  assert.ok(more.packedMoves.length>=2);
  for(const code of more.packedMoves)assert.ok(even.turn(decodeCuboidTurn(code),true));
  assert.ok(even.solved);

  const rectangular=new Cuboid([13,14,15],true);
  for(const move of rectangular.scramble(randomFor(67255),74))assert.ok(rectangular.turn(move));
  const result=await planCuboidSnapshot(structuredClone(rectangular));
  assert.equal(result.status,'solved');
  for(const move of result.moves)assert.ok(rectangular.turn(move));
  assert.ok(rectangular.solved);
});

test('rejects local and cross-orbit impossible permutations although every moved cubie has a proper rigid pose', ()=>{
  const home=new CompactShape([10,11,12]).snapshot();
  const exactSwap=(a,b)=>{
    const snapshot=structuredClone(home);
    const find=key=>snapshot.pieces.find(p=>p.position.join()===key);
    const p=find(a),q=find(b);
    assert.ok(p.stickers.every(c=>c===-1)&&q.stickers.every(c=>c===-1));
    [p.position,q.position]=[q.position,p.position];
    return snapshot;
  };
  // These blank cubies can each reach the other's slot by a matching rigid
  // slice, but the lone odd permutation in one chiral set is impossible.
  const local=exactSwap('-1,-2,-3','-1,2,3'), before=JSON.stringify(local);
  const noLocal=solveMixedShapeSnapshot(local);
  assert.equal(noLocal.status,'invalid');
  assert.match(noLocal.message,/local placement|orientation invariant/);
  assert.equal(JSON.stringify(local),before);
  // Individually valid rigid poses in the full local S8. A lone transposition
  // toggles the shared Y-band parity and disagrees with every other equal orbit.
  const global=exactSwap('-1,-2,-1','-1,-2,1'), original=JSON.stringify(global);
  const noGlobal=solveMixedShapeSnapshot(global);
  assert.equal(noGlobal.status,'invalid');
  assert.match(noGlobal.message,/synchronized slice parities/);
  assert.equal(JSON.stringify(global),original);
});

test('a real whole-turn parity swap on a singleton layer is outside the stable solver, not mislabeled invalid',()=>{
  const model=new CompactShape([1,10,11]);
  const parity=model.parity.slice();
  assert.ok(model.turn({axis:0,layer:0,direction:1},true));
  assert.notDeepEqual(model.parity,parity);
  assert.equal(solveMixedShapeSnapshot(model.snapshot()).status,'unsupported');
});
