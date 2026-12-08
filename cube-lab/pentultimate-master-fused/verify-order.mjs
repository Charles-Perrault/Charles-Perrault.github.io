// Optional fully independent permutation-group order check.
import assert from 'node:assert/strict';
import { action, stabilizer } from '../gear-cube/stabilizer.mjs';
import { maps, orbits } from './model.mjs';
const factorial=n=>{let x=1n;for(let i=2n;i<=n;i++)x*=i;return x;};
const slots=orbits.filter(o=>o.length>1).flat(2), loc=new Map(slots.map((s,i)=>[s,i]));
const generators=maps.flatMap((p,i)=>i%2?[]:action(Uint8Array.from(slots.map(j=>loc.get(p[j]))),i>>1));
const exact=stabilizer(generators,slots.map((_,i)=>i)).levels.reduce((n,l)=>n*BigInt(l.paths.size),1n);
assert.equal(exact,[16n,9n,42n,18n].reduce((n,k)=>n*factorial(k)/2n,1n)*3n**15n*2n**17n);
console.log('Pentultimate Master Fused group:',String(exact));
