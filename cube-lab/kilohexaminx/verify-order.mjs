import assert from 'node:assert/strict';
import { action, stabilizer } from '../gear-cube/stabilizer.mjs';
import { maps } from './model.mjs';
const base=maps[0].map((_,i)=>i), generator=maps.flatMap((p,i)=>i%2?[]:action(Uint8Array.from(p),i>>1));
const table=stabilizer(generator,base);
const order=table.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n);
let f=1n;for(let i=2n;i<=20n;i++)f*=i;
assert.equal(order,(f/2n)*3n**19n);
console.log('Complete Kilohexaminx group:',String(order));
