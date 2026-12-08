import test from 'node:test';
import assert from 'node:assert/strict';
import { SuperXCube, SuperXState, restoreSnapshot, whole, invert } from './model.mjs';
import { solveSuperX } from './solver.mjs';

const turns = Array.from({length:9},(_,i)=>({axis:Math.floor(i/3),layer:i%3,direction:1}));
const surfaceKey = cube=>JSON.stringify(cube.surfaces);
const rng = seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/0x100000000);

test('four equal quarter turns restore each slice and its rigid surfaces',()=>{
  for(const move of turns){
    const cube=new SuperXCube(),start=surfaceKey(cube);
    assert.equal(cube.turn(move),true);
    assert.equal(cube.solved,false);
    assert.notEqual(surfaceKey(cube),start);
    for(let i=0;i<3;i++)assert.equal(cube.turn(move),true);
    assert.equal(cube.solved,true);
    assert.equal(surfaceKey(cube),start);
  }
});

test('rest shape has four square arms and two round caps',()=>{
  const cube=new SuperXCube();
  const corners=cube.surfaces.flat().flatMap(s=>s.vertices);
  assert.deepEqual([0,1,2].map(i=>Math.max(...corners.map(v=>v[i]))),[2.5,2.5,2]);
  assert.equal(corners.some(([x,y])=>Math.abs(x)>1.5&&Math.abs(y)>1.5),false);
  assert.ok(corners.some(([x,y,z])=>z===2&&Math.abs(Math.hypot(x,y)-1.2)<1e-9));
  const move={axis:0,layer:0,direction:1};
  cube.turn(move);
  const out=cube.surfaces.flat().flatMap(s=>s.vertices);
  assert.notDeepEqual([0,1,2].map(i=>Math.max(...out.map(v=>v[i]))),[2.5,2.5,2]);
  cube.turn(invert(move));
  assert.equal(cube.solved,true);
});

test('whole-puzzle turns preserve the solved shape and state',async()=>{
  const puzzle=new SuperXState();
  for(const turn of [...whole(0),...whole(2)]) puzzle.turn(turn);
  assert.equal(puzzle.solved,true);
  assert.deepEqual(await solveSuperX(puzzle.snapshot()),[]);
});

test('solve random freshly serialized states, including all three middle slices',async()=>{
  for(let seed=1;seed<=36;seed++){
    const source=new SuperXCube();
    for(const move of turns.filter(x=>x.layer===1)) source.turn(move);
    for(const move of source.scramble(rng(seed),40)) assert.equal(source.turn(move),true);
    const snapshot=JSON.parse(JSON.stringify(source.snapshot()));
    const target=restoreSnapshot(snapshot,new SuperXCube());
    const original = structuredClone(snapshot);
    const plan=await solveSuperX(snapshot);
    for(const move of plan) assert.equal(target.turn(move),true);
    assert.equal(target.solved,true,`seed ${seed}`);
    assert.deepEqual(snapshot,original,'solver does not mutate supplied state');
  }
});

test('duplicate slots and a lone flipped edge are rejected',async()=>{
  const state=new SuperXState(),bad=state.snapshot();
  bad.pieces[0]=structuredClone(bad.pieces[1]);
  assert.throws(()=>restoreSnapshot(bad),/slot|piece/);
  const lone=state.snapshot();
  const p=lone.pieces.find(p=>p.position[0]===2&&p.position[1]===2&&p.position[2]===0);
  [p.stickers[0],p.stickers[2]]=[p.stickers[2],p.stickers[0]];
  await assert.rejects(solveSuperX(lone),/Unreachable/);
});
