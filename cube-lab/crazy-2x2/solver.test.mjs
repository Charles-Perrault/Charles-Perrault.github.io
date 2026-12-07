import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Cube,faceCoordinates,solvedColors} from '../cube.mjs';
import {apply,applyWord,dot,home,mobile,moves,pieces,push,rotate,scramble,solved,stickers} from './model.mjs';
import {cycleCatalog,solveCrazy} from './solver.mjs';

test('canonical 000 frame has genuine attached opposite sectors and one fused corner',()=>{
  assert.equal(stickers.length,48);
  assert.equal(pieces.filter(p=>p.length===2).length,12);
  assert.equal(pieces.filter(p=>p.length===3).length,8);
  assert.equal(mobile.filter(p=>p.length===2).length,9);
  assert.equal(mobile.filter(p=>p.length===3).length,7);
  for(const pair of pieces.filter(p=>p.length===2)){
    const [a,b]=pair.map(id=>stickers[id]);
    assert.equal(dot(a.normal,b.normal),-1);
    assert.deepEqual(a.cell,b.cell);
  }
  for(const [id,permutation] of push.entries()){
    assert.equal(new Set(permutation).size,48);
    const {axis,direction}=moves[id];
    const changed=stickers.filter((tile,i)=>permutation[i]!==i);
    assert.equal(changed.filter(s=>s.kind===2).length,8);
    assert.equal(changed.filter(s=>s.kind===3).length,12);
    assert.ok(changed.filter(s=>s.kind===2).every(s=>s.normal[axis]===0));
    for(const [i,t] of stickers.entries()){
      if(permutation[i]===i)continue;
      const destination=stickers[permutation[i]];
      for(const point of t.polygon){
        const p=rotate(point,axis,-Math.PI/2*direction);
        assert.ok(destination.polygon.some(q=>p.every((v,k)=>Math.abs(v-q[k])<1e-8)));
      }
    }
    assert.deepEqual(applyWord(home,[id,id,id,id]),home);
    assert.deepEqual(applyWord(home,[id,id^1]),home);
  }
});

test('outer projection matches a standard 2×2, but an independent ring scramble does not',()=>{
  const cube=new Cube(2);let state=home;
  for(const id of [0,3,4,3,1,2,4,5,5,0]){
    const {axis,direction}=moves[id];
    cube.apply({axis,layer:1,turns:-direction});state=apply(state,id);
    for(const [i,tile] of stickers.entries()){
      if(tile.kind!==3)continue;
      const {col,row}=faceCoordinates[tile.face];
      assert.equal(cube.stickerAt(tile.face,Number(dot(tile.cell,row)>0),Number(dot(tile.cell,col)>0)),
                   solvedColors[stickers[state[i]].face]);
    }
  }
  const selected=[];
  for(const piece of mobile.filter(p=>p.length===2)){
    if(!selected.some(id=>stickers[id].face===stickers[piece[0]].face))selected.push(piece[0]);
    if(selected.length===3)break;
  }
  const ringOnly=applyWord(home,cycleCatalog(2).get(...selected));
  assert.ok(ringOnly.every((label,i)=>stickers[i].kind===2||label===i));
  assert.equal(solved(ringOnly),false);
  assert.deepEqual(applyWord(ringOnly,solveCrazy(ringOnly)),home);
});

test('complete constructive catalogs replay 48 full, independent snapshots',()=>{
  assert.equal(cycleCatalog(3).coverage,7*6*5*27);
  assert.equal(cycleCatalog(2).coverage,9*8*7*8);
  assert.deepEqual(solveCrazy(home),[]);
  let worst=0;
  for(let seed=1;seed<=48;seed++){
    let s=seed*291;
    const random=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
    const state=applyWord(home,scramble(random,25+seed)),before=state.slice();
    let progress=0;
    const plan=solveCrazy(state,fraction=>{
      assert.ok(fraction>=progress&&fraction<=1);progress=fraction;
    });
    assert.equal(progress,1);
    assert.deepEqual(state,before);
    assert.deepEqual(applyWord(state,plan),home);
    worst=Math.max(worst,plan.length);
  }
  console.log('Longest verified Crazy 000 replay:',worst,'quarter turns.');
});
