import test from 'node:test';
import assert from 'node:assert/strict';
import {dot} from '../shape-mods/geometry.mjs';
import {axes,moves,destinations,parts,tiles,createState,fromState,label,isSolved,turn,scramble,affected,variantNames} from './model.mjs';
import {statistics,solve} from './solver.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);

test('tetrahedral cut regions, paint sectors and exact detent actions',()=>{
  assert.equal(tiles.length,48);
  assert.deepEqual([1,2,3].map(kind=>parts.filter(p=>p.kind===kind).length),[4,6,4]);
  for(const {mask,faces} of parts)for(const [axis,n] of axes.entries()){
    const side=affected(mask,axis)?1:-1;
    for(const {points} of faces)assert.ok(points.every(p=>side*dot(p,n)>=-1e-8));
  }
  for(const [i,m] of moves.entries()){
    assert.equal(new Set(destinations[i]).size,48);
    assert.ok(destinations[i].every((dst,src)=>destinations[i^1][dst]===src));
    const home=createState();
    assert.deepEqual([m,m,m].reduce(turn,home),home);
  }
});

test('complete distance tables distinguish which orientations matter',()=>{
  assert.deepEqual(statistics('classic'),{positions:324,diameter:4});
  assert.deepEqual(statistics('ii'),{positions:324,diameter:4});
  assert.deepEqual(statistics('ultimate'),{positions:8748,diameter:7});
  assert.deepEqual(statistics('iii'),{positions:8748,diameter:7});
  const witness=['U','L','U','L','U','L'].map(x=>moves.find(m=>label(m)===x));
  assert.ok(isSolved(witness.reduce(turn,createState('classic')),'classic'));
  assert.ok(!isSolved(witness.reduce(turn,createState('ultimate')),'ultimate'));
  for(const o of [1,2,4,8]){
    const tip=(variant)=>new Set(tiles.flatMap(({mask},i)=>mask===o?[createState(variant)[i]]:[]));
    assert.equal(tip('ii').size,1);
    assert.ok(tip('ultimate').size>1);
  }
});
test('history-free imported paint states replay to exact archived goals',()=>{
  for(const variant of Object.keys(variantNames))for(const [seed,length] of [[2,1],[7,6],[449,20],[715,46],[3455,100],[25711,250]]){
    const home=createState(variant),word=scramble(home,variant,length,rng(seed)),state=word.reduce(turn,home);
    assert.ok(!isSolved(state,variant));
    const imported=fromState(JSON.parse(JSON.stringify(Array.from(state))),variant);
    const plan=solve(imported,variant);
    assert.ok(plan.length<=statistics(variant).diameter);
    assert.ok(isSolved(plan.reduce(turn,imported),variant));
    if(length>100)console.log(variant+' 250-turn import replayed in '+plan.length+' turns');
  }
});
test('impossible same-count paint import is rejected as unreachable',()=>{
  const fabricated=createState();
  const id=fabricated.findIndex(c=>c!==fabricated[0]);
  [fabricated[0],fabricated[id]]=[fabricated[id],fabricated[0]];
  assert.throws(()=>solve(fabricated),/unreachable/i);
  assert.throws(()=>fromState(Array(48).fill(0)),/color counts/i);
});
