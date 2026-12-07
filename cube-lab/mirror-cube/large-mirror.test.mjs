import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Cube,scrambleMoves} from '../cube.mjs';
import {boundsFromState,createPieces,isLegalTurn,isSolved,surfaceCells,surfaceCount,turnPieces,validSize} from './model.mjs';
import {sizeIssue} from './surface-renderer.mjs';
import {solveMirror} from './solver.mjs';

const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
test('surface enumeration is quadratic and uses each slot only once',()=>{
  for(const n of [2,3,13,32,100]){
    const surface=Array.from(surfaceCells(n));
    assert.equal(surface.length,6*n*n-12*n+8);
    assert.equal(surfaceCount(n),surface.length);
    assert.equal(new Set(surface.map(p=>p.join(','))).size,surface.length);
  }
  for(const n of [2,3,13,32,100,1000,1_000_000])assert.ok(validSize(n));
  for(const bad of [0,1,3.3,Infinity,NaN,Number.MAX_SAFE_INTEGER])assert.ok(!validSize(bad));
  assert.equal(sizeIssue(100,{textureLimit:16384,memoryHint:1}),'');
  assert.match(sizeIssue(512,{textureLimit:256,memoryHint:4}),/GPU.*texels/);
  assert.match(sizeIssue(10000,{textureLimit:16384,memoryHint:2}),/estimated.*MiB/);
});

test('visible sticker state determines exact physical cubie bounds after real moves',()=>{
  for(const n of [2,3,13,20]){
    const cube=new Cube(n), pieces=createPieces(n);
    for(const m of scrambleMoves(n,rng(n),16)){
      cube.apply(m);
      turnPieces(pieces,m.axis,m.layer,m.turns,n,m.endLayer);
    }
    for(const p of pieces){
      const a=boundsFromState(cube,p.cell), vertices=p.faces.flatMap(face=>face.points);
      for(let axis=0;axis<3;axis++){
        const values=vertices.map(v=>v[axis]);
        assert.ok(Math.abs(Math.min(...values)-a[axis][0])<1e-10);
        assert.ok(Math.abs(Math.max(...values)-a[axis][1])<1e-10);
      }
    }
  }
});

test('real Mirror solver restores all stickers at 13, 20, 24, 32 and 100',async()=>{
  for(const [n,count] of [[13,35],[20,34],[24,50],[32,55],[100,40]]){
    const cube=new Cube(n);
    for(const m of scrambleMoves(n,rng(n*21),count))cube.apply(m);
    assert.ok(!isSolved(cube));
    const faces=cube.faces.map(f=>f.slice()),orientations=cube.orientations.slice();
    const plan=await solveMirror({size:n,faces,orientations});
    assert.ok(plan.length);
    for(const move of plan){assert.ok(isLegalTurn(move,n));cube.apply(move);}
    assert.ok(isSolved(cube),n+'×'+n+' did not restore the exact frame');
    console.log(n+'×'+n,count+' legal scramble turns ->',plan.length,'verified moves');
  }
});
