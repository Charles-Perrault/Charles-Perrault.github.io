import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DinoCube, dinoCorners, dinoSlots, dinoColors, dinoFaces, dinoCornerContains,
  dinoCornerName, dinoMoves, dinoDestinations, rotateDinoVector, isEvenDinoPermutation } from './model.mjs';
import { solveDino } from './solver.mjs';

const rng = seed => () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/0x100000000);
const replay = (model, word) => { for (const move of word) assert.equal(model.turn(move),true); };
const key = p => p.map(n=>n||0).join(',');
const cube = Array.from({length:12},(_,i)=>i);
const near = (a,b) => Math.abs(a-b)<1e-12;
const cross = ([x,y,z], [a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
const sub = (a,b) => a.map((n,i)=>n-b[i]);
const dot = (a,b) => a.reduce((sum,n,i)=>sum+n*b[i],0);

test('six-color Dino exterior has 24 correctly wound equal triangles',()=>{
  assert.equal(dinoFaces.length,24);
  assert.equal(dinoSlots.length,12);
  assert.equal(dinoCorners.length,8);
  for(const {vertices,normal} of dinoFaces){
    assert.equal(vertices.length,3);
    assert.ok(vertices.every(p=>dot(p,normal)===1));
    const a=cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0]));
    assert.ok(near(dot(a,normal),2));
  }
  const model=new DinoCube();
  assert.deepEqual([...new Set(model.faces.map(f=>f.color))].sort(),[...dinoColors].sort());
  for(let face=0;face<6;face++) assert.equal(model.faces.filter(f=>f.face===face).length,4);
});

test('each 120-degree turn rotates exactly three edge pieces and their triangles',()=>{
  for(const [i,{corner,direction}] of dinoMoves.entries()){
    const model=new DinoCube();
    const before=model.faces;
    const map=dinoDestinations[i], directionVector=dinoCorners[corner];
    assert.equal(map.filter((to,from)=>to!==from).length,3);
    assert.equal(key(rotateDinoVector(directionVector,corner,direction)),key(directionVector));
    for(const slot of dinoSlots.keys()){
      assert.equal(map[slot]!==slot,dinoCornerContains(corner,slot));
      assert.equal(map[map[map[slot]]],slot);
    }
    assert.ok(model.turn({corner,direction}));
    const after=model.faces;
    for(const {slot,normal,vertices,color} of before){
      const moved=dinoCornerContains(corner,slot);
      const target=after.find(f=>f.slot===map[slot]&&key(f.normal)===key(moved?rotateDinoVector(normal,corner,direction):normal));
      assert.equal(target.color,color);
      const oriented=vertices.map(v=>key(moved?rotateDinoVector(v,corner,direction):v)).sort();
      assert.deepEqual(oriented,target.vertices.map(key).sort());
    }
    assert.equal(model.solved,false);
    assert.ok(model.turn({corner,direction:-direction}));
    assert.ok(model.canonical && model.solved);
  }
});

test('constructive macros solve every single 3-cycle and 1000 arbitrary legal placements',()=>{
  for(let a=0;a<12;a++) for(let b=a+1;b<12;b++) for(let c=b+1;c<12;c++) for(const [j,k] of [[b,c],[c,b]]){
    const p=[...cube];
    p[a]=j;p[j]=k;p[k]=a;
    const model=new DinoCube(p);
    replay(model,solveDino(model.snapshot()));
    assert.ok(model.canonical);
  }
  const random=rng(309845);
  let planMax=0, total=0;
  for(let n=0;n<1000;n++){
    const p=[...cube];
    for(let i=11;i>0;i--){const j=Math.floor(random()*(i+1));[p[i],p[j]]=[p[j],p[i]];}
    if(!isEvenDinoPermutation(p)) [p[0],p[1]]=[p[1],p[0]];
    const snap={permutation:Object.freeze(p)}, model=new DinoCube(p), progress=[];
    const plan=solveDino(snap,(fraction)=>progress.push(fraction));
    replay(model,plan);
    assert.ok(model.solved);
    assert.deepEqual(snap.permutation,p);
    assert.ok(progress.every((f,i)=>f>(progress[i-1]??-1)),'fixed-piece progress must increase');
    planMax=Math.max(planMax,plan.length);total+=plan.length;
  }
  console.log(`Dino: 440 oriented triples, then 1000 seeded even permutations; mean ${(total/1000).toFixed(1)}, max ${planMax} turns.`);
});

test('a published mirror solution counts as solved and invalid snapshots are rejected',()=>{
  const model=new DinoCube(), names=dinoCorners.map((_,i)=>dinoCornerName(i).toLowerCase());
  const word="urb urf urb' ulf urf drb' urb' ulb dlb' dlf".split(' ');
  replay(model,word.map(token=>({corner:names.indexOf(token.slice(0,3)),direction:token.endsWith("'")?1:-1})));
  assert.ok(model.solved);
  assert.equal(model.canonical,false);
  assert.deepEqual(solveDino(model.snapshot()),[]);
  assert.throws(()=>solveDino({}),/missing/i);
  assert.throws(()=>solveDino({permutation:[1,0,...cube.slice(2)]}),/even permutation/i);
  assert.equal(model.turn({corner:-1,direction:1}),false);
  assert.equal(model.turn({corner:0,direction:2}),false);
});
