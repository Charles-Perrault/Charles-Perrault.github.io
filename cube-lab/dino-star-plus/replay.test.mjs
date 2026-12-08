import test from 'node:test';
import assert from 'node:assert/strict';
import {dot} from '../shape-mods/geometry.mjs';
import {axes,moves,stickers,destinations,createState,fromState,isCanonical,isSolved,turn,affected,scramble} from './model.mjs';
import {tiles,cutSurfaces} from './geometry.mjs';
import {solve,statistics} from './solver.mjs';
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('Dino Star Plus inventory, four-color version, detent support and inverses',()=>{
  assert.equal(axes.length,14);
  assert.equal(stickers.filter(s=>!s.wing).length,24);
  assert.equal(stickers.filter(s=>s.wing).length,24);
  assert.equal(new Set(stickers.map(s=>s.color)).size,4);
  for(const [i,move] of moves.entries()){
    const p=destinations[i],period=move.axis<6?4:3;
    assert.equal(new Set(p).size,48);
    assert.ok(p.every((v,j)=>destinations[i^1][v]===j));
    assert.equal(p.filter((v,j)=>v!==j).length,move.axis<6?24:9);
    let state=createState();
    for(let k=0;k<period;k++)state=turn(state,move);
    assert.ok(isCanonical(state));
  }
});

test('Pillowed silhouette facets fit the correct side of every physical cut',()=>{
  for(const [{id},mesh] of stickers.map(s=>[s,tiles[s.id]])){
    assert.ok(mesh.length>1);
    for(const [{n,d},axis] of axes.map((a,i)=>[a,i])){
      const side=affected(stickers[id],axis)?1:-1;
      assert.ok(mesh.every(({v})=>v.every(p=>side*(dot(n,p)-d)>=-1e-7)),
        `facet straddled cut ${axis}, tile ${id}`);
    }
  }
  assert.ok(cutSurfaces.every(c=>c.length>=36));
});

test('constructive upper bound and history-free solve batches',()=>{
  const stats=statistics();
  assert.equal(stats.tipPermutations,40320);
  assert.equal(stats.wingCycles,4048);
  assert.equal(stats.labeledStates,82066561189639164666681753600000n);
  assert.equal(stats.upperBound,412);
  for(const [seed,length] of [[1,1],[2,3],[55,30],[170,60],[983,120],[98333,200]]){
    const state=fromState(JSON.parse(JSON.stringify(Array.from(scramble(createState(),length,rng(seed)).reduce(turn,createState())))));
    assert.ok(!isSolved(state));
    const solution=solve(state);
    if(length<=4)assert.ok(solution.length<=length);
    assert.ok(solution.length<=stats.upperBound);
    assert.ok(isCanonical(solution.reduce(turn,state)));
    console.log(`Dino Star Plus seed ${seed}, ${length} scramble turns: ${solution.length} verified turns`);
  }
});

test('indistinguishable colors and broken-piece false states',()=>{
  const state=createState(),paint=stickers[state[3]].color;
  const same=stickers.find(s=>s.id>3&&s.wing&&s.color===paint).id;
  [state[3],state[same]]=[state[same],state[3]];
  assert.ok(isSolved(state));
  assert.deepEqual(solve(state),[]);
  [state[0],state[1]]=[state[1],state[0]];
  assert.throws(()=>solve(state),/unreachable/i);
  [state[0],state[6]]=[state[6],state[0]];
  assert.throws(()=>fromState(state),/split/i);
});
