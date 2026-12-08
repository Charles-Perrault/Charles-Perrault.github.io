import { normals,pieces,poseId,sideOf,home,apply,solved,moves,deserialize } from './model.mjs';
import { rotateExact } from '../trifurcation-cube/exact.mjs';
const memo=[], byId=[];
function put(pose){const obj=poseId(pose);byId[obj.id]=obj.pose;return obj.id;}
put(home()[0]);
const bits=(i,id)=>{
 let row=memo[id];
 if(!row)row=memo[id]=[];
 if(row[i]!==undefined)return row[i];
 let inc=0,block=0;
 for(let a=0;a<normals.length;a++){
   const t=sideOf(byId[id],i,a);
   if(t<0)block|=1<<a;
   else if(t>0)inc|=1<<a;
 }
 return row[i]={inc,block};
};
const rotations=[];
function movePose(id,j){
 const table=rotations[id]??(rotations[id]=[]);
 return table[j]??(table[j]=put(rotateExact(poseId(byId[id]),j).pose));
}
const key=s=>String.fromCharCode(...s,...s.map(x=>x>>>16));
const inverse=j=>j-j%4+(3-j%4);
function eachChild(s,last,visit){
 const members=new Uint32Array(s.length);let block=0,inc=0;
 for(let i=0;i<s.length;i++){const f=bits(i,s[i]);block|=f.block;inc|=members[i]=f.inc;}
 if(last>=0)inc&=~(1<<moves[last].axis);
 for(let a=inc&~block;a;a&=a-1){
   const b=a&-a,j=(31-Math.clz32(b))*4;
   for(let k=j;k<j+4;k++){
      const t=s.map((id,i)=>members[i]&b?movePose(id,k):id);
      if(visit(t,k))return true;
   }
 }
 return false;
}
let table;
function buildGoal(){
 if(table)return table;
 const s=new Uint32Array(pieces.length), d=2;
 const seen=new Map([[key(s),{back:-1,depth:0}]]);
 const queue=[{s,last:-1}];
 for(let i=0;i<queue.length;i++){
   const {s,last}=queue[i],depth=seen.get(key(s)).depth;
   if(depth>=d)break;
   eachChild(s,last,(t,j)=>{
     const k=key(t);
     if(!seen.has(k)){seen.set(k,{depth:depth+1,back:inverse(j)});queue.push({s:t,last:j});}
   });
 }
 return table={seen,depth:d};
}
let patterns;
const singleDepth=4;
function buildPatterns(){
 if(patterns)return;
 patterns=pieces.map((_,i)=>{
   const q=[0], ds=new Map([[0,0]]);
   for(const id of q){
     const d=ds.get(id);if(d===singleDepth)break;
     for(let a=bits(i,id).inc;a;a&=a-1){
       const j=4*(31-Math.clz32(a&-a));
       for(let k=j;k<j+4;k++){
          const t=movePose(id,k);if(!ds.has(t)){ds.set(t,d+1);q.push(t);}
       }
     }
   }
   return ds;
 });
}
const score=s=>{
 let h=0, n=0, max=0, denominator=0;
 const unique=new Set();
 for(let i=0;i<s.length;i++){
   const id=s[i];if(!id)continue;
   n++;unique.add(id);
   const d=patterns[i].get(id)??singleDepth+1;
   const e=poseId(byId[id]).e;
   h+=d;denominator+=e;max=Math.max(max,d,Math.ceil(e/2));
 }
 return {quality:h+unique.size*1.5+n*.1+.29*denominator,lower:max};
};
export {deserialize as validate};
export function solve(snapshot,progress=()=>{},options={}){
 const state=deserialize(snapshot);
 if(solved(state))return [];
 buildPatterns();
 const target=buildGoal();
 const initial=Uint32Array.from(state,put), cap=options.exactDepth??Infinity;
 const complete=(s,p,rec)=>{
   const word=p.slice();
   while(rec.back>=0){
     const j=rec.back;word.push(j);
     let found;
     eachChild(s,-1,(t,k)=>{if(k===j){found=t;return true;}});s=found;
     rec=target.seen.get(key(s));
   }
   const solution=word.map(j=>moves[j]);
   if(!solved(apply(state,solution)))throw new Error('Trifurcation Plus replay did not solve.');
   return solution;
 };
 const first=target.seen.get(key(initial));if(first)return complete(initial,[],first);
 const counts=options.beamWidths??[90,350];
 for(const width of counts){
   let beam=[{s:initial,path:[],rank:0}], total=0;
   const seen=new Set([key(initial)]);
   for(let depth=0;depth<30&&beam.length;depth++){
     let ans;
     progress('Looking for aligned cuts · '+total.toLocaleString()+' states checked');
     const next=[];
     for(const {s,path} of beam) {
       if(eachChild(s,path.at(-1)??-1,(t,j)=>{
         const k=key(t);if(seen.has(k))return false;
         seen.add(k);total++;
         const hit=target.seen.get(k);
         if(hit){ans=complete(t,[...path,j],hit);return true;}
         const {quality}=score(t);next.push({s:t,path:[...path,j],rank:quality});
       }))return ans;
     }
     next.sort((a,b)=>a.rank-b.rank);
     beam=next.slice(0,width);
   }
 }
 // Beam ranking is only a fast attempt. The exact fallback permits repeated
 // non-inverse turns on the same axis and makes no assumption about a fixed
 // relative angle after multiple turns by the same rotor.
 let visited=0, outcome;
 const path=[], active=new Set();
 function dfs(s,left){
   const k=key(s);visited++;
   if(active.has(k))return;
   const hit=target.seen.get(k);
   if(hit&&hit.depth<=left){outcome=complete(s,path,hit);return true;}
   if(!left||score(s).lower>left)return;
   active.add(k);
   const ret=eachChild(s,-1,(t,j)=>{
     if(path.length&&j===inverse(path.at(-1)))return;
     path.push(j);
     const yes=dfs(t,left-1);path.pop();return yes;
   });
   active.delete(k);return ret;
 }
 for(let n=1;n<=cap;n++){
   progress('Exact search, depth '+n+' · '+visited.toLocaleString()+' states checked');
   if(dfs(initial,n))return outcome;
 }
 return null;
}
