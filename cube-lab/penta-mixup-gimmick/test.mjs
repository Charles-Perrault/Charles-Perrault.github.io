import assert from 'node:assert/strict';
import {createSolver} from './solver.mjs';
const api=createSolver(),p=api.p,h=p.home();
assert.equal(p.pieces.length,33);
assert.equal(p.moves.length,37);
assert.equal(p.legal(h).filter(i=>p.moves[i].kind==='side').length,0);
assert.equal(api.prepare().shapes,2);
assert.equal(api.prepare().groupOrder,842764124160000000n);
const unlock=p.nextMixup(h);
assert.ok(unlock.length>=2);
assert.ok(unlock.reduce(p.turn,h));
for(const id of p.legal(h))assert.ok(p.solved(p.turn(p.turn(h,id),p.moves[id].inverse)));
let max=0;
for(let seed=1;seed<=16;seed++){
 let t=seed,state=p.home(),side=0;
 const random=n=>Math.floor((t=(Math.imul(1664525,t)+1013904223)>>>0)/4294967296*n);
 for(let i=0;i<120;i++){
  const legal=p.legal(state),move=(i%3===0?p.nextMixup(state)[0]:undefined)??legal[random(legal.length)];
  side+=Number(p.moves[move].kind==='side');
  state=p.turn(state,move);
  assert.ok(state);
 }
 assert.ok(side>20);
 const plan=api.solve(JSON.parse(JSON.stringify(state)));
 for(const move of plan){state=p.turn(state,move);assert.ok(state);}
 assert.ok(p.solved(state));
 max=Math.max(max,plan.length);
}
console.log('Gimmick: two complete phase classes; 16 history-free 120-turn solves; longest replay '+max+'.');
