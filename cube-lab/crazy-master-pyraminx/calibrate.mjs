import {algebra,moves} from './model.mjs';
const {maps}=algebra,id=maps[0].map((_,i)=>i),gens=moves.flatMap((_,i)=>i%2===0&&!moves[i].follows?[i]:[]);
const compose=(a,b)=>a.map(x=>b[x]);
const invert=a=>{const b=a.slice();a.forEach((x,i)=>b[x]=i);return b;};
const inv=w=>w.toReversed().map(x=>x^1);
const comm=(a,b)=>compose(compose(compose(a,b),invert(a)),invert(b));
const support=a=>Array.from({length:id.length/12},(_,k)=>Array.from(a.slice(k*12,k*12+12)).filter((x,i)=>x!==k*12+i).length);
const gcd=(a,b)=>b?gcd(b,a%b):a,lcm=(a,b)=>a/gcd(a,b)*b;
function cycleOrder(a,k){
 let left=new Set(Array.from({length:12},(_,i)=>i+k*12)),order=1;
 while(left.size){const first=left.values().next().value;let cur=first,n=0;do{left.delete(cur);cur=a[cur];n++;}while(cur!==first);order=lcm(order,n);}
 return order;
}
const pure=new Map(),seen=new Set(),cluster=new Map();
function note(a,w){
 const degrees=support(a);if(!degrees.some(Boolean))return;
 const skip=new Set([4,6,7,8,10].filter(k=>pure.has(k)&&pure.get(k).length<=w.length));
 if(degrees.filter(Boolean).length===1&&degrees.includes(3)){
  const k=degrees.indexOf(3);
  if([4,6,7,8,10].includes(k)&&!skip.has(k)){pure.set(k,w);console.log(k,w.length,JSON.stringify(w));}
  return;
 }
 if(w.length<=20){
  const tag=degrees.join(',')+':'+Array.from(a).join(',');
  if(!seen.has(tag)){
   seen.add(tag);const rank=degrees.reduce((p,x)=>p+x);
   const items=cluster.get(rank)??[];if(items.length<2000){items.push({a,w});cluster.set(rank,items);}
  }
 }
 for(const k of [4,6,7,8,10]){
  if(skip.has(k)||!degrees[k])continue;
  let p=1;
  for(let j=0;j<degrees.length;j++)if(degrees[j]&&j!==k)p=lcm(p,cycleOrder(a,j));
  if(p*w.length>140||p%cycleOrder(a,k)===0)continue;
  let x=id;
  for(let q=0;q<p;q++)x=compose(x,a);
  const s=support(x);
  if(s[k]===3&&s.filter(Boolean).length===1&&(!pure.has(k)||pure.get(k).length>p*w.length)){
   const word=Array.from({length:p},()=>w).flat();pure.set(k,word);console.log(k,word.length,JSON.stringify(word));
  }
 }
}
const opts=gens.flatMap(m=>[m,m^1]);
function explore(a,w,depth){
 if(w.length){
  note(a,w);
  for(const g of opts)note(comm(a,maps[g]),[...w,g,...inv(w),g^1]);
 }
 if(w.length===depth)return;
 for(const g of opts)if(moves[g].axis!==moves[w.at(-1)]?.axis)explore(compose(a,maps[g]),[...w,g],depth);
}
explore(id,[],3);
const macros=[...cluster.keys()].sort((a,b)=>a-b).slice(0,12).flatMap(k=>cluster.get(k)).slice(0,1000);
for(const {a,w} of macros)for(const g of opts)note(comm(a,maps[g]),[...w,g,...inv(w),g^1]);
for(let i=0;i<Math.min(260,macros.length);i++)for(let j=0;j<i;j++){
 const {a,w}=macros[i],{a:b,w:z}=macros[j];note(comm(a,b),[...w,...z,...inv(w),...inv(z)]);
}
console.log('FINAL',JSON.stringify([...pure]));
