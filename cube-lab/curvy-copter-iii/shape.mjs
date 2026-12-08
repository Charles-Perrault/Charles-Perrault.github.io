import {pieces,apply} from './geometry.mjs';
import {axes,angle,home,legal,moves,perform,turn,phase,inverse} from './model.mjs';
const tokenCache=new WeakMap(),tokens=new Map();
export function token(q,i){
 const mat=q[i];let row=tokenCache.get(mat);if(!row)tokenCache.set(mat,row=[]);
 if(row[i]===undefined){
  const k=pieces[i].vertices.map(p=>apply(mat,p).map(x=>Math.round(x*1e6)).join(',')).sort().join('/');
  if(!tokens.has(k))tokens.set(k,tokens.size);
  row[i]=tokens.get(k);
 }
 return row[i];
}
const h=home(), known=new Set(pieces.map((_,i)=>token(h,i)));
export const canonicalShape=q=>pieces.map((_,i)=>token(q,i)).sort((a,b)=>a-b).map(i=>String.fromCharCode(i&65535,i>>16)).join('');
const normal=canonicalShape(h);
export const isFlat=q=>canonicalShape(q)===normal;
const compact=({axis,from,to})=>({axis,from,to});
const score=q=>pieces.reduce((sum,_,i)=>sum+Number(!known.has(token(q,i))),0);
const tilted=q=>axes.reduce((s,_,i)=>s+Number(![0,3].includes(phase(q,i))),0);
let db=null;
export function table(maxDepth=3){
 if(db)return db;
 const root={q:h,path:[]},queue=[root];
 db=new Map([[normal,root]]);
 for(const {q,path} of queue){
  if(path.length>=maxDepth)continue;
  for(const m of moves(q)){
   if(path.at(-1)?.axis===m.axis)continue;
   const q1=perform(q,m), k=canonicalShape(q1);
   if(db.has(k))continue;const node={q:q1,path:[...path,compact(m)]};
   db.set(k,node);queue.push(node);
  }
 }
 return db;
}
export function shapePath(initial,width=100,maxDepth=40){
 const known=table(), initialKey=canonicalShape(initial), seen=new Set([initialKey]);
 const suffix=(q,knownPath)=>{
  const result=[];
  for(const original of knownPath.slice().reverse().map(inverse)){
   const candidate=legal(q,original.axis).find(m=>Math.abs(Math.sin((angle(m)-angle(original))/2))<1e-7);
   if(!candidate)return null;
   q=perform(q,candidate);result.push(compact(candidate));
  }
  return isFlat(q)?result:null;
 };
 const first=known.get(initialKey);
 const direct=first&&suffix(initial,first.path);if(direct)return direct;
 let frontier=[{q:initial,path:[]}];
 for(let d=0;d<maxDepth;d++){
  const next=[];
  for(const {q,path} of frontier)for(const m of moves(q)){
   if(path.at(-1)?.axis===m.axis)continue;
   const q1=perform(q,m),k=canonicalShape(q1),tail=known.get(k);
   if(tail){const k=suffix(q1,tail.path);if(k)return [...path,compact(m),...k];}
   if(seen.has(k))continue;seen.add(k);
   next.push({q:q1,path:[...path,compact(m)],rank:score(q1)+tilted(q1)*2});
  }
  if(!next.length)break;
  next.sort((a,b)=>a.rank-b.rank);frontier=next.slice(0,width);
 }
 return null;
}
