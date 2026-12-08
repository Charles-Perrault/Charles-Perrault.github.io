import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dot,rotate,sub} from '../hexashift/solid.mjs';
if(!process.env.TEST_CRAZY_MODE){
 for(const variant of ['A','B','C']){
  const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url)],{
   env:{...process.env,TEST_CRAZY_MODE:variant},stdio:'inherit',
  });
  assert.equal(result.status,0);
 }
}else{
 globalThis.location={search:'?mode='+process.env.TEST_CRAZY_MODE};
 const {algebra,axes,canTurn,home,mode,moves,moving,pieces,planes,pointers,solved,turn,valid,variants,worldVector}=await import('./model.mjs');
 const {solve}=await import('./solver.mjs');
 const slots=home();
 assert.equal(pieces.length,86);
 assert.equal(pieces.filter(p=>p.faces.some(f=>f.mark)).length,{A:2,B:3,C:1}[mode]);
 assert.equal(moves.length,32);
 assert.deepEqual(moves.filter((_,i)=>i%8===0).map(m=>m.layers[1]),variants[mode]);
 const nearness=(a,b)=>Math.hypot(...sub(a,b))<1e-7;
 function replay(state,id){
  const m=moves[id],next=turn(state,id);
  assert(next&&canTurn(state,id));
  const worldAxis=worldVector(state,m.n);
  for(const [i,p] of pieces.entries()){
   const mid=worldVector(state,p.center,state[i]),radius=dot(mid,worldAxis);
   const layer=planes.filter(d=>radius>=d-1e-8).length;
   const moving=m.layers.includes(layer);
   for(const v of [p.center,p.vertices[0]]){
    const previous=worldVector(state,v,state[i]);
    const expected=moving?rotate(previous,worldAxis,m.angle):previous;
    assert(nearness(expected,worldVector(next,v,next[i])));
   }
  }
  const tracked=axes.filter(n=>!nearness(worldVector(state,n),worldVector(next,n))).length;
  assert.equal(tracked,m.layers.includes(2)?3:0);
  return next;
 }
 for(const [id,m] of moves.entries()){
  const a=replay(slots,id),b=replay(a,id),c=replay(b,id);
  assert.deepEqual(turn(a,m.inverse),slots);
  assert.deepEqual(c,slots);
  assert.deepEqual(pointers(a),algebra.base.map(p=>algebra.maps[id][p]));
 }
 assert.throws(()=>solve([0,0,0]));
 let longest=0,seed=0xca2cc7;
 for(let i=0;i<16;i++){
  let state=slots;
  for(let j=0;j<160;j++){
   seed=Math.imul(seed,1664525)+1013904223>>>0;
   state=turn(state,seed>>>27);
  }
  const imported=JSON.parse(JSON.stringify(state));
  assert(valid(imported)&&!solved(imported));
  const plan=solve(imported);
  assert(solved(plan.reduce(replay,imported)));
  longest=Math.max(longest,plan.length);
 }
 console.log(mode+': 86 tagged bodies, archived locks, rotating frame, 32 inverse-order checks, 16×160 history-free imported states; longest '+longest);
}
