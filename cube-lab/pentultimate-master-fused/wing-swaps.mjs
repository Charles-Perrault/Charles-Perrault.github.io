import { maps } from './model.mjs';
import { wingSwapSeed } from './seeds.mjs';
const invert=w=>w.slice().reverse().map(i=>i^1);
export function wingTable(orbit,protectedSlots){
  const slots=orbit.flat(), local=new Map(slots.map((i,k)=>[i,k])), n=slots.length;
  const m=maps.map(p=>slots.map(i=>local.get(p[i])));
  const p=wingSwapSeed.reduce((p,g)=>p.map(i=>m[g][i]),slots.map((_,i)=>i));
  const touched=p.flatMap((v,i)=>i!==v?[i]:[]);
  if(touched.length!==4||p.some((v,i)=>p[v]!==i)||protectedSlots.some(i=>wingSwapSeed.reduce((j,g)=>maps[g][j],i)!==i))
    throw Error('Master Fused wing double-swap does not protect its orbit.');
  const [a]=touched,b=p[a],c=touched.find(i=>i!==a&&i!==b),d=p[c];
  function code(a,b,c,d){
    if(a>b)[a,b]=[b,a];
    if(c>d)[c,d]=[d,c];
    if(a>c)[a,b,c,d]=[c,d,a,b];
    return ((a*n+b)*n+c)*n+d;
  }
  const root=code(a,b,c,d), prev=new Int32Array(n**4).fill(-1), via=new Uint8Array(n**4), dist=new Uint8Array(n**4);
  const q=[root];prev[root]=root;
  for(const k of q){
    const a=Math.floor(k/n**3),b=Math.floor(k/n**2)%n,c=Math.floor(k/n)%n,d=k%n;
    for(const [g,p] of m.entries()){
      const next=code(p[a],p[b],p[c],p[d]);
      if(prev[next]>=0)continue;
      prev[next]=k;via[next]=g;dist[next]=dist[k]+1;q.push(next);
    }
  }
  if(q.length!==n*(n-1)*(n-2)*(n-3)/8)throw Error('Incomplete Master Fused wing-swap table.');
  const swaps=(a,b,c,d)=>{
    let k=code(a,b,c,d),tail=[];
    if(prev[k]<0)throw Error('Invalid wing double swap.');
    while(k!==root){tail.push(via[k]);k=prev[k];}
    return tail.map(i=>i^1).concat(wingSwapSeed,tail.reverse());
  };
  return function repair(model,run){
    const p=slots.map(i=>local.get(model.permutation[i])), seen=new Set(),cycles=[];
    for(const i of p.keys()){
      if(seen.has(i))continue;
      const orbit=[];
      for(let j=i;!seen.has(j);j=p[j]){
        if(!Number.isInteger(j))throw Error('Master Fused wing left its orbit.');
        seen.add(j);orbit.push(j);
      }
      if(orbit.length>1)cycles.push(orbit.slice(1).map(j=>[i,j]));
    }
    while(cycles.length){
      const first=cycles[0].shift(), second=(cycles[1]??cycles[0]).shift();
      if(!second)throw Error('Master Fused wing parity is odd.');
      for(let j=cycles.length-1;j>=0;j--)if(!cycles[j].length)cycles.splice(j,1);
      if(new Set([...first,...second]).size===4){run(swaps(...first,...second));continue;}
      let best=Infinity,choice;
      for(let x=0;x<n;x++)if(!first.includes(x)&&!second.includes(x))
        for(let y=x+1;y<n;y++)if(!first.includes(y)&&!second.includes(y)){
          const cost=dist[code(...first,x,y)]+dist[code(...second,x,y)];
          if(cost<best){best=cost;choice=[x,y];}
        }
      run(swaps(...first,...choice));run(swaps(...second,...choice));
    }
    if(slots.some(i=>model.permutation[i]!==i))throw Error('Master Fused wing replay failed.');
  };
}
