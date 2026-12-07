import assert from 'node:assert/strict';
import { rotateDinoVector } from '../dino-cube/model.mjs';
import { MasterSkewb, skewbMoves, skewbCorners, skewbSurfaces, skewbPieceMoves, skewbCut, cornerDestinations, rexDestinations } from './model.mjs';
import { cornerTableSize, expectedCornerOrbit, solveMasterSkewb } from './solver.mjs';

const same=(p,q)=>p.every((x,i)=>Math.abs(x-q[i])<1e-7);
assert.equal(skewbSurfaces.length,78);
for(const [id,move] of skewbMoves.entries()){
  const {corner,direction}=move, axis=skewbCorners[corner];
  const active=Array.from(new Set(skewbSurfaces.filter(s=>skewbPieceMoves(s.piece,corner)).map(s=>s.piece)));
  assert.deepEqual([0,12,18,42].map((min,i)=>active.filter(p=>p>=min&&p<[12,18,42,50][i]).length),[3,3,9,4]);
  for(const s of skewbSurfaces){
    const rotates=skewbPieceMoves(s.piece,corner), rotate=p=>rotateDinoVector(p,corner,direction);
    assert(s.vertices.every(p=>(p.reduce((sum,x,i)=>sum+x*axis[i],0)-skewbCut)*(rotates?1:-1)>=-1e-7));
    const expected=rotates?s.vertices.map(rotate):s.vertices;
    assert(skewbSurfaces.some(t=>same(t.normal,rotates?rotate(s.normal):s.normal)&&
      t.vertices.length===expected.length&&expected.every(p=>t.vertices.some(q=>same(p,q)))));
  }
  for(const perm of [rexDestinations[id],cornerDestinations[id]])
    assert(perm.every((p,i)=>perm[perm[p]]===i));
}
assert.equal(cornerTableSize(),expectedCornerOrbit);
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);

assert.deepEqual(solveMasterSkewb(new MasterSkewb().snapshot()),[]);
const lengths=[];
for(const len of [1,2,3,10,30,73,150])for(const seed of [3,18,154,4354,14447]){
  const model=new MasterSkewb();
  for(const move of model.scramble(random(seed),len))assert(model.turn(move));
  const request=JSON.parse(JSON.stringify(model.snapshot()));
  assert.deepEqual(Object.keys(request).sort(),['corners','permutation']);
  const solved=solveMasterSkewb(request);
  const replay=new MasterSkewb(request);
  for(const move of solved)assert(replay.turn(move));
  assert(replay.solved);
  assert(replay.corners.every((j,i)=>j===i)||!solved.length);
  lengths.push(solved.length);
}
console.log('Master Skewb: 16 polygon/cut audits, exact corner coverage, 35 history-free solves; maximum', Math.max(...lengths),'turns.');
