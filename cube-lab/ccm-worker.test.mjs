import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { Cube, scrambleMoves } from './cube.mjs';
import { unpackTurns } from './packed-turns.mjs';

// Run the exact Web Worker entry in a real Node worker thread. The small
// shim preserves structured cloning, transferable buffers and isolation.
const bridge = `
  import {parentPort,workerData} from 'node:worker_threads';
  globalThis.self={postMessage:(message,transfer)=>parentPort.postMessage(message,transfer)};
  await import(workerData);
  parentPort.on('message',data=>self.onmessage({data}));
`;
const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(bridge)),
  {workerData:new URL('./solver-worker.mjs',import.meta.url).href});
function post(data){
  return new Promise((resolve,reject)=>{
    const results=[];
    const cleanup=()=>{worker.off('message',onMessage);worker.off('error',onError);};
    const onError=error=>{cleanup();reject(error);};
    const onMessage=m=>{
      results.push(m);
      if(m.error||m.streamEnd||m.packed||m.moves){cleanup();resolve(results);}
    };
    worker.on('message',onMessage);worker.on('error',onError);worker.postMessage(data);
  });
}
const large=process.argv.includes('--large');
const cases=[[4,40817],[8,88004],[64,65001],...(large?[[250,250101],[250,250102],[250,250103]]:[])];
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const settled=cube=>assert(cube.isSolved()&&new Set(cube.faces.map(f=>f[0])).size===6);
const exact=(a,b)=>a.faces.every((face,i)=>face.every((v,j)=>v===b.faces[i][j]))&&a.orientations.every((x,i)=>x===b.orientations[i]);
async function run(source,center,picture){
  const faces=source.faces.map(f=>f.slice()), orientations=source.orientations.slice();
  const begin=performance.now();
  const messages=await post({size:source.size,faces,orientations,center,picture});
  assert(exact(source,new Cube(source.size,faces,orientations)),'Worker mutated the original state passed in.');
  return {messages,ms:Math.round(performance.now()-begin)};
}
try {
  for(const [size,seed] of cases){
    const source=new Cube(size);
    for(const move of scrambleMoves(size,rng(seed),size===4?8:undefined))source.apply(move);
    const {messages,ms}=await run(source,'ccm');
    assert(!messages.some(m=>m.error),JSON.stringify(messages.find(m=>m.error)));
    assert(!messages.some(m=>m.batch||m.movesBatch||m.streamEnd),'CCM emits only a verified final plan, not partial moves.');
    assert(messages.some(m=>m.progress?.phase==='ccm-replay'));
    const done=messages.at(-1);
    assert.equal(done.backend,'Combined center moves (CCM)');
    assert(done.packed instanceof Uint32Array&&done.packed.length>0);
    const replay=source.clone();
    let sstm=0;
    for(const move of unpackTurns(done.packed)){
      replay.apply(move);sstm+=(move.endLayer??move.layer)-move.layer+1;
    }
    settled(replay);
    console.log(JSON.stringify({size,seed,ccmRecords:done.packed.length,sstm,ms}));
  }
  for(const [source,picture] of [[new Cube(3),null],[new Cube(4),{}]]){
    const {messages}=await run(source,'ccm',picture);
    assert(messages.some(m=>m.error?.includes('needs a color cube')));
    assert(!messages.some(m=>m.packed));
  }
  // An independent ordinary fast-worker replay on an 8×8. It retains the
  // original move-stream protocol and cannot report or label CCM.
  const defaultSource=new Cube(8);
  for(const move of scrambleMoves(8,rng(88004)))defaultSource.apply(move);
  const {messages:classic}=await run(defaultSource,'fast');
  assert(!classic.some(m=>m.error||m.backend?.includes('CCM')||m.progress?.phase.startsWith('ccm')));
  const classicReplay=defaultSource.clone();
  for(const m of classic){
    if(m.batch||m.packed)for(const x of unpackTurns(m.batch??m.packed))classicReplay.apply(x);
    if(m.moves||m.movesBatch)for(const x of m.moves??m.movesBatch)classicReplay.apply(x);
  }
  settled(classicReplay);
  console.log('CCM worker exact physical replay, unsupported-case safeguards, and normal fast-worker replay passed.');
} finally {
  await worker.terminate();
}
