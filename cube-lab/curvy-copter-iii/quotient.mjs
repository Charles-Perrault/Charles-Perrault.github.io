// Some rendered facets occupy duplicate isomorphic permutation orbits.
// Keep one orbit per exact generator action, rather than styling geometry
// forcing the Schreier solver to carry several identical coordinates.
export function quotient(maps,degree){
 const seen=new Set(), orbits=[];
 for(let p=0;p<degree;p++){
  if(seen.has(p))continue;
  const queue=[p];seen.add(p);
  for(const i of queue)for(const map of maps)if(!seen.has(map[i])){seen.add(map[i]);queue.push(map[i]);}
  orbits.push(queue);
 }
 function equivalent(a,b){
  if(a.length!==b.length)return false;
  for(const start of b){
   const assign=new Map([[a[0],start]]), reverse=new Set([start]), queue=[a[0]];
   let bad=false;
   for(const u of queue){
    for(const g of maps){
     const next=g[u],target=g[assign.get(u)];
     if(assign.has(next)){if(assign.get(next)!==target){bad=true;break;}}
     else if(reverse.has(target)){bad=true;break;}
     else {assign.set(next,target);reverse.add(target);queue.push(next);}
    }
    if(bad)break;
   }
   if(!bad)return true;
  }
  return false;
 }
 const distinct=[];
 for(const o of orbits)if(!distinct.some(a=>equivalent(a,o)))distinct.push(o);
 distinct.sort((a,b)=>a.length-b.length);
 const kept=distinct.flat(),index=new Map(kept.map((i,j)=>[i,j]));
 const reduce=p=>Uint16Array.from(kept,i=>index.get(p[i])??65535);
 return {kept,base:kept.map((_,i)=>i),maps:maps.map(reduce),reduce,orbits:distinct.map(o=>o.map(i=>index.get(i)))};
}
