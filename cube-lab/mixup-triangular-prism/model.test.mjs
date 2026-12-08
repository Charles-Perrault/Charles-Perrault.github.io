import test from 'node:test';
import assert from 'node:assert/strict';
import { canTurn, home, legal, moves, pieces, scramble, shapeKey, solved, turn } from './model.mjs';
import { solve } from './solver.mjs';
test('the archive sweep gives 7/19/7 pieces and a 60° outer setup unlocks side flips',()=>{
 assert.deepEqual([0,1,2].map(layer=>pieces.filter(p=>p.layer===layer).length),[7,19,7]);
 const before=home(), available=state=>legal(state).filter(i=>moves[i].kind==='side');
 assert.deepEqual(available(before),[]);
 assert.deepEqual(available(turn(before,5)),[]);
 const aligned=turn(before,10);
 assert.equal(available(aligned).length,6);
 const next=turn(aligned,15);
 assert.ok(next);
 assert.notDeepEqual(next,aligned);
 assert.deepEqual(turn(next,15),aligned);
});
test('all cuts reverse exactly in the four legality classes',()=>{
 const start=home(), shapes=[start], visited=new Set([shapeKey(start)]);
 for(const state of shapes)for(let move=0;move<moves.length;move++){
  const next=turn(state,move);
  assert.equal(Boolean(next),canTurn(state,move));
  if(!next)continue;
  assert.deepEqual(turn(next,moves[move].inverse),state);
  const key=shapeKey(next);
  if(!visited.has(key)){visited.add(key);shapes.push(next);}
 }
 assert.equal(shapes.length,4);
});
test('deep independently seeded state-only mixes include frequent side turns and replay exactly',()=>{
 for(const [seed,length] of [[701,30],[182,40],[4001,60],[718,70],[81,90],[997,100],[65921,130],[8188,150],[8183,180],[4651,200],[7306,225],[9694,250]]){
  let s=seed;
  const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const path=scramble(home(),length,random);
  assert.equal(path.length,length);
  assert.ok(path.filter(id=>moves[id].kind==='side').length>=Math.floor(length/8));
  const state=path.reduce(turn,home()),imported=JSON.parse(JSON.stringify(state));
  const solution=solve(imported);
  assert.ok(solution.length>0);
  assert.ok(solved(solution.reduce((draft,move)=>{
    const next=turn(draft,move);assert.ok(next);return next;
  },state)));
 }
 assert.throws(()=>solve([99]),/invalid/i);
});
