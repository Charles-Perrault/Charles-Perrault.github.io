import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CompactShape} from './compact-shape.mjs';
import {shapeWorkerSnapshot,restoreShapeWorkerSnapshot} from './shape-state-io.mjs';
import {planCuboidSnapshot} from './solver-worker.mjs';
import {decodeCuboidTurn} from './mixed-orbit-solver.mjs';

const randomFor=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
async function replay(model){
  const {data,transfer}=shapeWorkerSnapshot(model), input=structuredClone(data,{transfer});
  const fresh=restoreShapeWorkerSnapshot(input), t=performance.now();
  const result=await planCuboidSnapshot(input);
  assert.equal(result.status,'solved',result.message);
  for(const code of result.packedMoves)assert.ok(fresh.turn(decodeCuboidTurn(code),true));
  assert.deepEqual(fresh.snapshot(),new CompactShape(model.dimensions).snapshot());
  return {plan:result.packedMoves.length,elapsedMs:Math.round(performance.now()-t)};
}
test('one-layer boards with two even dimensions remain stable and solve fresh imported shape shifts',async()=>{
  for(const [dimensions,seed] of [[[1,40,42],83941],[[42,40,1],3545],[[100,1,102],9188]]){
    const model=new CompactShape(dimensions);
    for(const move of model.scramble(randomFor(seed),97))assert.ok(model.turn(move,true));
    assert.equal(model.solved,false);
    console.log(dimensions,await replay(model));
  }
});
test('a real parity-swapped thin bar solves by a rigid reorientation and local spins',async()=>{
  for(const dimensions of [[1,1,40],[1,41,1],[44,1,1]]){
    const model=new CompactShape(dimensions), normal=dimensions.findIndex(d=>d>1);
    for(const move of model.scramble(randomFor(797),120))assert.ok(model.turn(move,true));
    const current=model.bounds().findIndex(([a,b])=>a!==b);
    if(current===normal){
      const axis=(normal+1)%3;
      assert.ok(model.turn({axis,layer:0,direction:1},true));
    }
    assert.notEqual(model.bounds().findIndex(([a,b])=>a!==b),normal);
    const {plan}=await replay(model);
    assert.ok(plan<=2+2*model.pieceCount);
  }
});

test('thin mixed boards solve fresh imported non-native parity after substantial shape movement',async()=>{
  for(const [dimensions,seed] of [[[35,1,36],67851],[[50,51,1],11779],[[1,64,65],841915]]){
    const model=new CompactShape(dimensions);
    const initial=model.parity.slice(), singleton=dimensions.indexOf(1);
    assert.ok(model.turn({axis:singleton,layer:0,direction:1},true));
    assert.notDeepEqual(model.parity,initial);
    const random=randomFor(seed);
    let applied=0;
    for(const item of model.scramble(random,200)){
      const move=model.levelMoves(item), a=(move.axis+1)%3,b=(move.axis+2)%3;
      if(model.levels(move.axis).length===1&&model.parity[a]!==model.parity[b])continue;
      assert.ok(model.turn(move,true));
      if(++applied===150)break;
    }
    assert.equal(applied,150);
    assert.notDeepEqual(model.parity,initial,'imported parity genuinely differs');
    console.log(dimensions,'swapped parity',await replay(model));
  }
});

test('sheet centerline with a proper but isolated sign swap is not reachable',async()=>{
  const dimensions=[1,32,35], home=new CompactShape(dimensions), original=home.snapshot();
  const ids=original.pieces.flatMap((p,id)=>p.position[0]===0&&p.position[2]===0&&Math.abs(p.position[1])===1?[id]:[]);
  assert.equal(ids.length,2);
  assert.ok(home.turn({axis:0,layer:0,direction:1},true));
  assert.ok(home.turn({axis:0,layer:0,direction:1},true));
  const rigid=home.snapshot();
  for(const id of ids)original.pieces[id]=rigid.pieces[id];
  const result=await planCuboidSnapshot(original);
  assert.equal(result.status,'invalid');
  assert.match(result.message,/centerline/);
});

test('all-odd thin sheets retain physical centerline spins and solve every other occupied orbit',async()=>{
  for(const [dimensions,seed] of [[[1,9,11],987131],[[1,33,35],55219],[[65,1,67],987131]]){
    const model=new CompactShape(dimensions);
    for(const move of model.scramble(randomFor(seed),180))assert.ok(model.turn(move,true));
    assert.equal(model.oneTurnSolution(),null);
    const result=await replay(model);
    assert.ok(result.plan>1);
    console.log(dimensions,'all-odd thin',result);
  }
});

test('all-odd thin center paint cannot disagree with its rigid centerline pose',async()=>{
  const dims=[1,33,35], model=new CompactShape(dims), input=model.snapshot();
  const axis=1, levels=model.levels(axis);
  for(let layer=0;layer<levels.length;layer++)assert.ok(model.turn({axis,layer,direction:1},true));
  const center=input.pieces.findIndex(p=>p.position.every(v=>v===0));
  input.pieces[center]=model.snapshot().pieces[center];
  const result=await planCuboidSnapshot(input);
  assert.equal(result.status,'invalid');
  assert.match(result.message,/rigid rotation/);
});
