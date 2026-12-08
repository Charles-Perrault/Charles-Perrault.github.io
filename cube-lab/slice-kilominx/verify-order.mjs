// Independent check of the paired-coordinate constructive factorization.
import assert from 'node:assert/strict';
import { maps } from './model.mjs';
import { action, stabilizer } from '../gear-cube/stabilizer.mjs';
const g=maps.flatMap((p,i)=>i%2?[]:action(Uint8Array.from(p),i/2));
const table=stabilizer(g,maps[0].map((_,i)=>i));
const order=table.levels.reduce((v,l)=>v*BigInt(l.paths.size),1n);
assert.equal(order,(3628800n/2n)*2n**9n*3n**10n);
console.log('Complete Slice Kilominx group:',String(order));
