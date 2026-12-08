import assert from 'node:assert/strict';
import { action, stabilizer } from '../gear-cube/stabilizer.mjs';
import { maps } from './model.mjs';
const f=n=>{let p=1n;for(let k=2n;k<=n;k++)p*=k;return p;};
const base=Array.from({length:180},(_,i)=>i);
const generators=maps.flatMap((p,i)=>{
  if(i%2)return [];
  const a=i>>1;
  const effects=base.map(j=>j<120?p[j]:Math.floor((j-120)/5)===a?120+5*a+((j-120)%5+4)%5:j);
  return action(Uint8Array.from(effects),a);
});
const table=stabilizer(generators,base);
const exact=table.levels.reduce((n,l)=>n*BigInt(l.paths.size),1n);
assert.equal(exact,(f(20n)/2n)*3n**19n*(f(30n)/2n)*2n**29n*5n**12n);
console.log('Hexaminx complete frame group:',String(exact));
