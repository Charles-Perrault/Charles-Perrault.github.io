import assert from 'node:assert/strict';
import test from 'node:test';
import { createState, dot, inLayer, inverseId, isSolved, moves, rotate, scramble, stickers, sub, turn, vertices } from './model.mjs';
import { orientedOrbitSize, solveCornerOctahedron } from './solver.mjs';

test('physical 90-degree cap/tip turns carry exact polygons and independent layers',()=>{
  assert.equal(stickers.length,72);
  assert.equal(moves.length,36);
  for(const [id,m] of moves.entries()){
    assert.equal(new Set(m.map).size,72);
    assert.equal(m.map.filter((v,i)=>v!==i).length,m.tip?4:16);
    for(const [src,sticker] of stickers.entries()){
      const dst=m.map[src];
      assert.equal(inLayer(sticker,m),src!==dst);
      assert.equal(moves[inverseId(id)].map[dst],src);
      if(src!==dst)for(const p of sticker.polygon){
        const q=rotate(p,vertices[m.axis],-m.direction*Math.PI/2);
        assert.ok(stickers[dst].polygon.some(r=>dot(sub(q,r),sub(q,r))<1e-20));
      }
    }
  }
});
test('complete oriented edge triple lookup has 24×22×20 entries',()=>{
  assert.equal(orientedOrbitSize(),10560);
});
test('400 independent long history-free sticker snapshots replay exactly',()=>{
  for(let seed=1;seed<=400;seed++){
    let n=seed;
    const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2**32);
    const state=createState();
    for(const move of scramble(random,seed%150+1))assert.ok(turn(state,move));
    const input=Array.from(state), plan=solveCornerOctahedron(input);
    for(const move of plan)assert.ok(turn(state,move));
    assert.deepEqual(state,createState(), 'seed '+seed);
  }
});
test('wrong axial signature and invalid edge invariants are rejected',()=>{
  const odd=createState();
  [odd[0],odd[1],odd[2],odd[3]]=[odd[2],odd[3],odd[0],odd[1]];
  assert.throws(()=>solveCornerOctahedron(odd),/Unreachable/);
  const flip=createState();[flip[0],flip[1]]=[flip[1],flip[0]];
  assert.throws(()=>solveCornerOctahedron(flip),/Unreachable/);
  const axial=createState();[axial[24],axial[25]]=[axial[25],axial[24]];
  assert.throws(()=>solveCornerOctahedron(axial),/vertex orientation/);
  assert.ok(isSolved(createState()));
  assert.deepEqual(solveCornerOctahedron(createState()),[]);
});
