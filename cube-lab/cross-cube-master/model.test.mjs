import test from 'node:test';
import assert from 'node:assert/strict';
import {home,moves,moving,pieces,poseVector,scramble,solved,turn,validState} from './model.mjs';
import {solve} from './solver.mjs';
const legalShape=state=>state.every((pose,id)=>{
 const [x,y,z]=poseVector(pieces[id].center,pose);
 return [x,y,z].filter(value=>Math.abs(value)>=2).length===1;
});
test('Cross Master has six 3×3×2 arms, no central cubies, and every archived slice',()=>{
 const start=home();
 assert.equal(pieces.length,108);
 assert.equal(moves.filter(move=>move.quarter).length,21);
 assert.equal(moves.length,63);
 assert.ok(legalShape(start));
 for(let id=0;id<moves.length;id++){
  assert.ok(moving(start,id));
  const next=turn(start,id);
  assert.ok(validState(next)&&legalShape(next));
  assert.deepEqual(turn(next,moves[id].inverse),start);
 }
 const example=turn(start,10);
 assert.equal(solve(example).length,1);
});
test('isolated-cycle solver exactly replays twelve independently seeded 30–250-turn imports',()=>{
 for(const [seed,n] of [[481,30],[73,36],[96,45],[124,60],[8013,75],[82,90],[164,100],[427,120],[6514,150],[78,180],[919,215],[64135,250]]){
  let s=seed;
  const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const state=scramble(home(),n,random).reduce(turn,home());
  assert.ok(legalShape(state)&&validState(state));
  const imported=JSON.parse(JSON.stringify(state)), result=solve(imported);
  assert.ok(result.length>0&&result.length<1800,`${n}:${result.length}`);
  assert.ok(solved(result.reduce((after,move)=>{
   const next=turn(after,move);
   assert.ok(next&&legalShape(next));
   return next;
  },imported)));
 }
 assert.throws(()=>solve([99]),/invalid/i);
});
