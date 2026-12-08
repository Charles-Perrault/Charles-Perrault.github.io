// Short normalized commutators seed the stabilizer. Use the true primitive
// turn costs to choose representatives instead of counting each macro alike.
const compose=(a,b)=>a.map(v=>b[v]);
const invert=a=>{const q=a.slice();a.forEach((v,i)=>q[v]=i);return q;};
const wordBack=w=>w.slice().reverse().map(id=>id^1);
const support=map=>map.reduce((k,v,i)=>k+Number(v!==i),0);
const stamp=map=>String.fromCharCode(...map);
export function strongMacros(generators,orbits,{limit=220,perType=45}={}){
 const first=generators.map(x=>({...x,ids:[x.word.move]}));
 const choose=first.filter(a=>a.word.length<=5);
 const cache=new Map(),baseById=new Map(first.map(g=>[g.word.move,g.word]));
 for(const [id,w] of [...baseById])if(!baseById.has(id^1))baseById.set(id^1,{move:id^1,length:w.length});
 function remember(map,ids,moved=support(map)){
  if(!moved)return;
  const primitiveCost=ids.reduce((t,id)=>t+baseById.get(id).length,0);
  const k=stamp(map),v=cache.get(k);
  if(!v||v.cost>primitiveCost)cache.set(k,{map,ids,moved,cost:primitiveCost});
 }
 for(const a of choose)for(const b of first){
  if(a.word.move===(b.word.move^1)||a.word.move===b.word.move)continue;
  const ids=[...a.ids,...b.ids,...wordBack(a.ids),...wordBack(b.ids)];
  const map=[a.map,b.map,a.backward,b.backward].reduce(compose);
  const moved=support(map);if(!moved||moved>20)continue;
  remember(map,ids,moved);
 }
 const types=new Map(),selected=[];
 const list=[...cache.values()].sort((a,b)=>a.moved-b.moved||a.cost-b.cost);
 for(const v of list){
  const type=orbits.map(r=>r.reduce((sum,i)=>sum+Number(v.map[i]!==i),0)).join(',');
  const n=types.get(type)??0;
  if(n>=perType)continue;
  types.set(type,n+1);selected.push(v);
  if(selected.length===limit)break;
 }
 return selected.flatMap(({map,ids,cost})=>{
  const backward=invert(map);
  const word={parts:ids.map(i=>baseById.get(i)),length:cost};
  const reverse={parts:wordBack(ids).map(i=>baseById.get(i)),length:cost};
  return [{map,backward,word},{map:backward,backward:map,word:reverse}];
 });
}
