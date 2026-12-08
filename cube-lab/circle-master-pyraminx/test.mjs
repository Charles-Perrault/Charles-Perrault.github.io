import assert from 'node:assert/strict';
import {algebra,axes,canTurn,home,moves,moving,pieces,planes,poseVector,pointers,signatures,solved,turn,valid} from './model.mjs';
import {solve} from './solver.mjs';
import {dot,rotate,sub} from '../hexashift/solid.mjs';
const slots=home();
assert.equal(pieces.length,86);
assert.equal(pieces.filter(p=>p.circle).length,52);
assert.equal(pieces.filter(p=>p.faces.some(f=>f.mark)).length,4);
assert.equal(moves.length,32);
assert.deepEqual(moves.slice(0,8).filter(m=>m.steps===1).map(m=>m.layers),[[0,2],[1],[3],[4]]);
function replay(state,id){
 const m=moves[id];
 if(!m)return null;
 const next=turn(state,id);
 assert(next&&canTurn(state,id));
 for(const [i,p] of pieces.entries()){
  const v=poseVector(p.center,state[i]),proj=dot(v,m.n);
  const layers=planes.filter(d=>proj>=d-1e-8).length;
  const expected=m.layers.includes(layers)?rotate(v,m.n,m.angle):v;
  assert(Math.hypot(...sub(expected,poseVector(p.center,next[i])))<1e-7);
 }
 return next;
}
for(const [id,m] of moves.entries()){
 const a=replay(slots,id),b=replay(a,id),c=replay(b,id);
 assert.deepEqual(turn(a,m.inverse),slots);
 assert.deepEqual(c,slots);
 assert.deepEqual(pointers(a),algebra.base.map(p=>algebra.maps[id][p]));
}
const ring=moving(slots,0),base=moving(slots,2);
const circle=p=>signatures[p.id][0][0]==='0';
assert(pieces.some(p=>p.circle&&circle(p)&&ring[p.id]&&!base[p.id]));
assert(pieces.some(p=>!p.circle&&signatures[p.id][0][0]==='2'&&ring[p.id]&&!base[p.id]));
assert(pieces.some(p=>!p.circle&&signatures[p.id][0][0]==='1'&&!ring[p.id]&&base[p.id]));
assert.deepEqual(solve(turn(slots,0)),[1]);
assert.throws(()=>solve([0,0,0]));
let longest=0,seed=0xabcc7;
for(let i=0;i<18;i++){
 let state=slots;
 for(let j=0;j<180;j++){
  seed=Math.imul(seed,1664525)+1013904223>>>0;
  state=turn(state,Math.floor(seed/2**32*moves.length));
 }
 const imported=JSON.parse(JSON.stringify(state));
 assert(valid(imported)&&!solved(imported));
 const plan=solve(imported);
 assert(solved(plan.reduce(replay,imported)));
 longest=Math.max(longest,plan.length);
}
console.log('86 bodies, 52 disk patches, synchronized 0/2, 32 physical turns, and 18 imported 180-turn states restored; longest '+longest);
