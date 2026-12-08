import { abstractStateTable, homeLoops } from './kernel.mjs';
import { loopEffect, composeEdges, addTips } from './residual.mjs';
let t=performance.now(), {parent,keys}=abstractStateTable();
const edgeWords=new Map(),tipWords=new Map();
const save = (map,index,word) => {
 if(index&&(!map.has(index)||map.get(index).length>word.length)) map.set(index,word);
};
for(const w of homeLoops(parent,keys.subarray(0,70000))){
 const [e,v]=loopEffect(w);
 save(edgeWords,e,w);
 if(!e)save(tipWords,v,w);
}
const choose=(map,compose)=>{
 let q=[0], visited=new Set(q), selected=[];
 for(const [val,w] of [...map].sort((a,b)=>a[1].length-b[1].length)){
   if(visited.has(val))continue;
   const gens=[...selected.map(([v])=>v),val];
   selected.push([val,w]);
   for(const a of q)for(const b of gens){
     const p=compose(a,b);
     if(!visited.has(p)){visited.add(p);q.push(p);}
   }
 }
 return [q.length,selected.map(([val,w])=>w)];
};
console.log(JSON.stringify({edges:choose(edgeWords,composeEdges),tips:choose(tipWords,addTips),edgeWords:edgeWords.size,tipWords:tipWords.size}));
console.error(performance.now()-t)
