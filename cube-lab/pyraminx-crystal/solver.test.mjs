import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyWord,faces,home,moves,pieceIndex,pieces,push,rotate,scramble,solved,step,stickers,undo} from './model.mjs';
import {cycleCatalog,solveCrystal} from './solver.mjs';

test('canonical geometry is a centerless dodecahedron with exact deep moves',()=>{
  // Jaap Scherphuis: https://www.jaapsch.net/puzzles/pyracrys.htm
  assert.equal(stickers.length,120);
  assert.equal(pieces.filter(ids=>ids.length===2).length,30);
  assert.equal(pieces.filter(ids=>ids.length===3).length,20);
  for(let f=0;f<12;f++){
    const polygons=stickers.filter(s=>s.face===f).map(s=>s.polygon.length);
    assert.equal(polygons.filter(n=>n===3).length,5);
    assert.equal(polygons.filter(n=>n===4).length,5);
  }
  for(const [id,perm] of push.entries()){
    const {face,direction}=moves[id];
    assert.equal(new Set(perm).size,120);
    for(let i=0;i<120;i++){
      const source=stickers[i], target=stickers[perm[i]];
      const moving=source.movingFaces.includes(face);
      if(!moving){assert.equal(perm[i],i);continue;}
      assert.equal(source.incident.length,target.incident.length);
      for(const v of source.polygon){
        const p=rotate(v,faces[face],-step*direction);
        assert.ok(target.polygon.some(q=>p.every((x,j)=>Math.abs(x-q[j])<1e-7)));
      }
    }
    const targets=pieces.map(pair=>[...new Set(pair.map(i=>pieceIndex[perm[i]]))]);
    assert.ok(targets.every(t=>t.length===1));
    const lengthCounts=[];
    for(const [piece,[next]] of targets.entries()){
      if(next===piece)continue;
      let count=1,p=next;while(p!==piece&&count<50){p=targets[p][0];count++;}
      assert.equal(count,5);lengthCounts.push(pieces[piece].length);
    }
    assert.equal(lengthCounts.filter(n=>n===2).length,10);
    assert.equal(lengthCounts.filter(n=>n===3).length,5);
    assert.deepEqual(applyWord(home,Array(5).fill(id)),home);
    assert.deepEqual(applyWord(home,[id,...undo([id])]),home);
  }
});

test('constructive catalog covers all oriented ordered triples on different pieces',()=>{
  assert.equal(cycleCatalog(3).coverage,20*19*18*27);
  assert.equal(cycleCatalog(2).coverage,30*29*28*8);
});

test('state-only solver restores all 120 stickers on seeded deep scrambles',()=>{
  assert.deepEqual(solveCrystal(home),[]);
  let worst=0;
  for(let seed=1;seed<=45;seed++){
    let r=seed*35;
    const random=()=>(r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296;
    const start=applyWord(home,scramble(random,50+seed));
    const snapshots=structuredClone(start);
    let progress=0;
    const plan=solveCrystal(snapshots,(fraction)=>{
      assert.ok(fraction>=progress&&fraction<=1);progress=fraction;
    });
    assert.equal(progress,1);
    assert.deepEqual(snapshots,start);
    assert.ok(solved(applyWord(start,plan)));
    worst=Math.max(worst,plan.length);
  }
  assert.ok(worst<520);
  console.log('Worst verified solution:',worst,'moves.');
});

test('single edge flip is not mistaken for a legal state',()=>{
  const state=home.slice(),[a,b]=pieces.find(p=>p.length===2);
  [state[a],state[b]]=[state[b],state[a]];
  assert.throws(()=>solveCrystal(state),/orientation|replay/);
});
