import assert from 'node:assert/strict';
import {makePuzzle} from './model.mjs';
const regular=makePuzzle('regular');
assert.equal(regular.moves.length,32);
assert.ok(regular.pieces.length>20);
for(const move of regular.legal(regular.home())) {
 const next=regular.turn(regular.home(),move);
 assert.ok(next);
 assert.ok(regular.solved(regular.turn(next,regular.moves[move].inverse)));
}

const {createSolver}=await import('./solver.mjs');
for(const [variant,count,classes,order] of [['regular',53,4,1409228906688833126400000000000n],['wall',63,32,2556904928296218824540160000000000000n]]){
 const api=createSolver(variant),p=api.p,summary=api.prepare();
 assert.equal(p.pieces.length,count);
 assert.equal(p.pieces.filter(b=>b.faces.some(f=>f.color!==null)).length,32);
 assert.equal(summary.shapes,classes);
 assert.equal(summary.groupOrder,order);
 assert.equal(p.legal(p.home()).filter(m=>p.moves[m].kind==='side').length,variant==='wall'?0:5);
 let longest=0,leastMix=1000;
 for(let seed=1;seed<=16;seed++){
  let state=p.home(),t=seed,sideMoves=0,previous=-1;
  const rand=n=>Math.floor((t=(Math.imul(1664525,t)+1013904223)>>>0)/4294967296*n);
  for(let i=0;i<120;i++){
   const legal=p.legal(state).filter(m=>m!==p.moves[previous]?.inverse&&m!==previous);
   const side=legal.filter(m=>p.moves[m].kind==='side');
   const pool=side.length&&rand(4)<3?side:legal;
   const seek=i%3===0?p.nextMixup(state):[];
   const m=seek[0]??pool[rand(pool.length)],next=p.turn(state,m);
   assert.ok(next);
   if(p.moves[m].kind==='side')sideMoves++;
   state=next;previous=m;
  }
  leastMix=Math.min(leastMix,sideMoves);
  const plan=api.solve(JSON.parse(JSON.stringify(state)));
  assert.ok(plan.length>0);
  for(const m of plan){state=p.turn(state,m);assert.ok(state);}
  assert.ok(p.solved(state));
  longest=Math.max(longest,plan.length);
 }
 assert.ok(leastMix>0);
 console.log(variant,classes+' legal phase classes, 16 imported 120-turn replays, at least '+leastMix+' mixup half-turns per scramble; longest plan '+longest+'.');
}
