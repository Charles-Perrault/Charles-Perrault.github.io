import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moves,legal,canTurn,turn,moving,pieces,scramble,solved,shapeKey} from './model.mjs';
import {solve} from './solver.mjs';
test('the archive starts with four vertical edge seams and six face axes',()=>{
 assert.equal(pieces.length,16);
 const atHome=home(), available=legal(atHome), edge=available.filter(code=>moves[code].kind==='edge');
 assert.equal(edge.length,4);
 assert.ok(edge.every(code=>moves[code].normal[2]===0&&moving(atHome,code).filter(Boolean).length===2));
 const moved=turn(atHome,0);
 assert.ok(legal(moved).some(code=>moves[code].kind==='edge'&&moves[code].normal[2]!==0));
 assert.ok(edge.some(code=>!canTurn(moved,code)));
});
test('every legal move in all 2,187 cut patterns has exact inverse',()=>{
 const initial=home(), states=[initial],keys=new Set([shapeKey(initial)]);
 for(const state of states)for(const id of legal(state)){
  const next=turn(state,id);assert.deepEqual(turn(next,moves[id].inverse),state);
  const key=shapeKey(next);
  if(!keys.has(key)){keys.add(key);states.push(next);}
 }
 assert.equal(states.length,2187);
});
test('representative mixed 30–250-turn imports solve without history',()=>{
 for(const [seed,n] of [[41,30],[895,50],[1299,70],[8188,100],[401,120],[6234,173],[771,200],[664,225],[998,250]]){
  let s=seed;
  const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const path=scramble(home(),n,random);
  assert.ok(path.filter(move=>moves[move].kind==='edge').length>=n/5);
  assert.ok(path.some(move=>moves[move].kind==='face'));
  const state=path.reduce(turn,home()), imported=JSON.parse(JSON.stringify(state));
  const solution=solve(imported);
  assert.ok(solution.length>0&&solution.length<1000);
  assert.ok(solved(solution.reduce((current,move)=>{const next=turn(current,move);assert.ok(next);return next;},imported)));
 }
 assert.throws(()=>solve([99]),/invalid/i);
});
