import {stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {generators} from './macrogroups.mjs';
import {quotient} from './quotient.mjs';
import {strongMacros} from './strong-macros.mjs';
const compose=(a,b)=>a.map(v=>b[v]);
const inverse=w=>w.slice().reverse().map(id=>id^1);
const permStamp=(map)=>String.fromCharCode(...map);
function parity(map,orbit){
 const seen=new Set();let odd=0;
 for(let a of orbit){
  if(seen.has(a))continue;
  let len=0;
  while(!seen.has(a)){seen.add(a);len++;a=map[a];}
  odd^=(len-1)&1;
 }
 return odd;
}
const tripleKey=([a,b,c])=>a<b&&a<c?a+':'+b+':'+c:b<c?b+':'+c+':'+a:c+':'+a+':'+b;
function expandWord(w){
 if(w.parts)return w.parts.flatMap(expandWord);
 if(w.inverse)return inverse(expandWord(w.inverse));
 return [w.move];
}
function cycleSeeds(orbits,strong){
 const seeds=new Map();
 for(const g of strong){
  const moved=g.map.flatMap?g.map.flatMap((v,i)=>v===i?[]:[i]):Array.from(g.map).flatMap((v,i)=>v===i?[]:[i]);
  if(moved.length!==3)continue;
  const orbit=orbits.findIndex(o=>o.includes(moved[0]));
  if(!moved.every(i=>orbits[orbit].includes(i)))continue;
  const a=moved[0],b=g.map[a],c=g.map[b];
  if(g.map[c]!==a)continue;
  const list=seeds.get(orbit)??[];
  list.push({points:[a,b,c],path:expandWord(g.word),cost:g.word.length});
  seeds.set(orbit,list);
 }
 return seeds;
}
function makeCycleTable(orbit,seeds,actions){
 const records=new Map(),queue=[];
 function write(record){
  const k=tripleKey(record.points), previous=records.get(k);
  if(previous&&previous.cost<=record.cost)return;
  records.set(k,record);
  (queue[record.cost]??=[]).push(record);
 }
 seeds.forEach(write);
 for(let i=0;i<queue.length;i++)for(const q of queue[i]??[]){
  if(records.get(tripleKey(q.points))!==q)continue;
  for(const a of actions){
   const id=a.word.move;
   write({points:q.points.map(p=>a.map[p]),path:[id^1,...q.path,id],cost:q.cost+2*a.word.length});
  }
 }
 if(records.size!==orbit.length*(orbit.length-1)*(orbit.length-2)/3)return null;
 return records;
}
export function prepareFinish(methods,degree){
 const projection=quotient(methods.map(m=>m.p),degree);
 const projected=methods.map((m,i)=>({...m,p:projection.maps[i]}));
 const basic=generators(projected), strong=strongMacros(basic,projection.orbits,{limit:10000,perType:10000});
 const seeds=cycleSeeds(projection.orbits,strong);
 const light=basic.filter(g=>g.word.length<=5), pure=[];
 for(const [i,g] of seeds){
  const orbit=projection.orbits[i],table=makeCycleTable(orbit,g,light);
  if(table)pure.push({i,orbit,table});
 }
 const core=projection.orbits.filter((_,i)=>!pure.some(r=>r.i===i)).flat();
 const coreIndex=new Map(core.map((v,i)=>[v,i])),orient=pure.map((_,i)=>core.length+2*i);
 const encode=p=>Uint16Array.from([
  ...core.map(v=>coreIndex.get(p[v])??65535),
  ...pure.flatMap(({orbit},i)=>{const b=parity(p,orbit);return [orient[i]+b,orient[i]+(b^1)];}),
 ]);
 const id=Uint16Array.from({length:core.length+2*pure.length},(_,i)=>i);
 const unique=new Map();
 for(const g of [...basic,...strong]){
  const map=encode(g.map), back=encode(g.backward),k=permStamp(map), before=unique.get(k);
  if(map.some((v,i)=>v!==i)&&(!before||g.word.length<before.word.length))
    unique.set(k,{map,backward:back,word:g.word});
 }
 const chain=stabilizer([...unique.values()],Array.from(id));
 const codeToAction=new Map(basic.flatMap(a=>[[a.word.move,a.map],[a.word.move^1,a.backward]]));
 return {projection,pure,encode,chain,codeToAction};
}
export function finish(state,prepared){
 const {projection,pure,encode,chain,codeToAction}=prepared;
 let p=projection.reduce(state);
 if(p.includes(65535))return null;
 const core=encode(p);
 if(core.includes(65535))return null;
 const result=solvePermutation(core,chain,{maxMoves:Infinity});
 for(const id of result)p=compose(p,codeToAction.get(id));
 for(const {orbit,table} of pure){
  if(parity(p,orbit))return null;
  while(true){
   const bad=orbit.filter(i=>p[i]!==i);
   if(!bad.length)break;
   const a=bad[0],b=p[a];
   const c=p[b]===a?p[bad.find(x=>x!==a&&x!==b)]:p[b];
   const record=table.get(tripleKey([b,a,c]));
   if(!record)return null;
   for(const id of record.path)p=compose(p,codeToAction.get(id));
   result.push(...record.path);
  }
 }
 return p.every((x,i)=>x===i)?result:null;
}
