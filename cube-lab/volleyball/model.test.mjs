import test from 'node:test';
import assert from 'node:assert/strict';
import {antipodes,colorOf,home,moves,scramble,slots,solved,tracks,turn,validState} from './model.mjs';
import {solve} from './solver.mjs';
test('exact three 12-cycles and six distinct meetings',()=>{
 assert.equal(slots.length,30);
 assert.deepEqual(tracks.map(t=>t.length),[12,12,12]);
 const pairs=[];
 for(let a=0;a<3;a++)for(let b=a+1;b<3;b++){
  const shared=tracks[a].filter(i=>tracks[b].includes(i));
  assert.equal(shared.length,2);
  assert.equal(antipodes[shared[0]],shared[1]);pairs.push(...shared);
 }
 assert.equal(new Set(pairs).size,6);
 assert.equal(new Set(home().map(colorOf)).size,6);
 for(let id=0;id<6;id++){
  let s=home();
  for(let step=0;step<12;step++){
   const next=turn(s,id);
   assert.deepEqual(turn(next,moves[id].inverse),s);s=next;
  }
  assert.deepEqual(s,home());
 }
});
test('replay 32 fresh 50–400 turn imports without history',()=>{
 let seed=216798,max=0;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const depth of [50,101,200,401])for(let i=0;i<8;i++){
  const s=JSON.parse(JSON.stringify(scramble(home(),depth,random).reduce(turn,home())));
  assert.ok(validState(s));const plan=solve(s);max=Math.max(max,plan.length);
  assert.ok(solved(plan.reduce((state,id)=>{assert.ok(moves[id]);return turn(state,id);},s)));
 }
 assert.ok(max<1800);console.log('32 deep replay maximum:',max);
});
