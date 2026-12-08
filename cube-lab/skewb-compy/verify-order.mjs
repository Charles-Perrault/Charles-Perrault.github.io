// Independent Schreier–Sims check of the constructive solver's state count.
import assert from 'node:assert/strict';
import { action, stabilizer } from '../gear-cube/stabilizer.mjs';
import { archiveMoves, destinations, tipMaps, moveIndex } from './model.mjs';
const order=maps=>{
  const gens=maps.flatMap((p,i)=>action(Uint8Array.from(p),i));
  const base=Array.from({length:maps[0].length},(_,i)=>i);
  return stabilizer(gens,base).levels.reduce((n,l)=>n*BigInt(l.paths.size),1n);
};
const expected=239500800n**6n*360n*972n**2n;
const physical=order(destinations.filter((_,i)=>i%2===0));
assert.equal(physical,expected);
const n=destinations[0].length;
const archive=order(archiveMoves.flatMap((m,i)=>{
  if(i%2)return [];
  const body=m.layer==='tip'?Array.from({length:n},(_,i)=>i):
    destinations[moveIndex(m.layer==='ring'?{...m,layer:'outer'}:m)];
  return [body.concat(tipMaps[i].map(k=>n+k))];
}));
assert.equal(archive,expected*3n**8n);
console.log('Exact group orders: physical',String(physical),'pCubes archive',String(archive));
