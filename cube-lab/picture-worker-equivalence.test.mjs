import assert from 'node:assert/strict';
import test from 'node:test';
import { Cube,parseMoves } from './cube.mjs';
import { PictureState } from './cube-display.mjs';
import { isPictureSolved } from './picture-equivalence.mjs';
import { solveBlindCentersInPlace } from './solver.mjs';
import { unpackTurns } from './packed-turns.mjs';

const outputs=[];
globalThis.self={ postMessage: event=>outputs.push(event) };
await import('./solver-worker.mjs');
const collect=(cube,state,groups)=>({data:{
  size:cube.size,faces:cube.faces,orientations:cube.orientations,center:'fast',picture:{
    faces:state.channels.map(channel=>channel.faces),orientations:state.channels[0].orientations,groups,
  },
}});

test('worker emits no moves to correct a visually solved duplicate-center swap',async()=>{
 const plan=[],s=new PictureState(4),c=new Cube(4),f=[0,2,4];
 solveBlindCentersInPlace(c,({moves})=>plan.push(...moves),(face,row,col,slots,layers)=>{
  const next=row===1&&col===1&&f.includes(face)?f[(f.indexOf(face)+1)%3]:face;
  return slots.findIndex(([a,r,l])=>a===next&&layers[r]===row&&layers[l]===col);
 });
 for (const m of plan) {s.apply(m);c.apply(m);}
 assert.equal(c.isSolved(),false);
 assert.equal(s.isSolved(),false);
 assert.equal(isPictureSolved(s,[0,1,0,3,0,5]),true);
 outputs.length=0;
 await self.onmessage(structuredClone(collect(c,s,[0,1,0,3,0,5])));
 assert.deepEqual(outputs,[{moves:[]}]);
});

test('worker still solves rotated picture tiles and closes its streamed plan',async()=>{
 const s=new PictureState(3),c=new Cube(3);
 for(const m of parseMoves('R U',3)){s.apply(m);c.apply(m);}
 assert.equal(isPictureSolved(s,[0,0,0,0,0,0]),false);
 outputs.length=0;
 await self.onmessage(structuredClone(collect(c,s,[0,0,0,0,0,0])));
 assert.equal(outputs.some(x=>x.error),false);
 const plan=outputs.flatMap(x=>x.batch?Array.from(unpackTurns(x.batch)):x.movesBatch??x.moves??[]);
 assert.ok(plan.length);
 for(const m of plan)s.apply(m);
 assert.equal(isPictureSolved(s,[0,0,0,0,0,0]),true);
 assert.ok(outputs.some(x=>x.streamEnd));
});
