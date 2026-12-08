// Independently check the constructive factorization on production move maps.
import assert from 'node:assert/strict';
import { action, stabilizer } from '../gear-cube/stabilizer.mjs';
import { geometries } from './model.mjs';

const factorial=(n)=>{let x=1n;for(let i=2n;i<=n;i++)x*=i;return x;};
const signedEdges=factorial(30n)/2n*2n**29n;
const factors={ordinary:signedEdges*3n**20n,master:signedEdges**2n*(factorial(60n)/2n)*3n**40n};
for(const [kind,g] of Object.entries(geometries)){
  const fixedRemoved=g.orbits.filter(o=>o.length>1).flat(), byIndex=new Map(fixedRemoved.map((x,i)=>[x,i]));
  const words=g.destinations.flatMap((p,i)=>i%2===0&&g.moveList[i].layer!=='wide'?
    action(Uint16Array.from(fixedRemoved.map(i=>byIndex.get(p[i]))),i>>1):[]);
  const base=fixedRemoved.map((_,i)=>i);
  const exact=stabilizer(words,base).levels.reduce((v,level)=>v*BigInt(level.paths.size),1n);
  assert.equal(exact,factors[kind]);
  console.log(kind,'complete group order:',String(exact));
}
