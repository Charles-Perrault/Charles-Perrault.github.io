import test from 'node:test';
import assert from 'node:assert/strict';
import {getStaticPuzzle,STATIC_PUZZLES} from './puzzles.mjs';
import {createSimulator} from './engine.mjs';
const id='cuboctahedron-2x3x3-extended';
test('source model is separately registered and retains the half/quarter cut stack',()=>{
  assert.ok(STATIC_PUZZLES.some(x=>x.id===id),'new model missing');
  const d=getStaticPuzzle(id);
  assert.equal(d.shardIndex,2580);
  assert.equal(d.xmlSha256,'70ed6efaec6cd59d8ef82fe1b236b1f05474eec3980729a57550d6c6b4f6114d');
  assert.deepEqual(d.axes.map(a=>a.planeDistances),[[-1/6,1/6],[-1/6,1/6],[0]]);
  assert.deepEqual(d.axes.map(a=>a.layerAngles[0]),[Math.PI,Math.PI,Math.PI/2]);
  assert.equal(d.pieces.length,26);
  assert.equal(d.totalStickers,86);
  assert.ok(Math.abs(d.totalPaintedArea-(3+Math.sqrt(3)))<1e-8);
  assert.ok(Math.abs(Math.max(...d.pieces.flatMap(p=>p.vertices.map(v=>v[2])))-2/3)<1e-8);
});
test('half-turn and quarter-turn are reversible, and regaining the initial color directions solves',()=>{
  assert.ok(STATIC_PUZZLES.some(x=>x.id===id),'new model missing');
  const s=createSimulator(getStaticPuzzle(id));
  assert.ok(s.isSolved());
  const home=s.listLegalMoves({includeInverse:true});
  assert.equal(home.length,16);
  for(const m of home){
    assert.ok(s.applyMove(m));
    assert.ok(s.applyMove({...m,dir:-m.dir}));
    assert.equal(s.isSolved(),true);
    s.reset();
  }
  assert.ok(s.applyMove({axis:2,layer:0,dir:1}));
  assert.equal(s.isSolved(),false);
});

test('side half-turn changes cap membership; 120 seeded turns replay legally without history',()=>{
  const s=createSimulator(getStaticPuzzle(id));
  const caps=()=>s.listLegalMoves().filter(m=>m.axis===2).map(m=>m.movingCount);
  assert.deepEqual(caps(),[9,17]);
  s.applyMove({axis:0,layer:0,dir:1},{recordHistory:false});
  assert.deepEqual(caps(),[12,14]);
  s.reset();
  let n=52; const turns=[];
  for(let i=0;i<120;i++){
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    const m=s.listLegalMoves({includeInverse:true});
    const pick=m[n%m.length];
    s.applyMove(pick,{recordHistory:false});
    turns.push(s.invertMove(pick));
  }
  assert.equal(s.moveCount,0);
  while(turns.length) s.applyMove(turns.pop(),{recordHistory:false});
  assert.ok(s.isSolved());
  assert.equal(s.moveCount,0);
});
