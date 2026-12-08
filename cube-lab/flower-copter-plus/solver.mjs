import { normals,pieces,poseId,sideOf,home,apply,solved,moves,deserialize,transform } from './model.mjs';
import { rotateExact } from './exact.mjs';
import { carrierCount,carrierOf } from './geometry.mjs';
import { regularSolve } from './regular.mjs';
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
 return table[j]??(table[j]=put(rotateExact(poseId(byId[id]),Math.floor(j/5),j%5).pose));
}
const key=s=>String.fromCharCode(...s,...s.map(x=>x>>>16));
const inverse=j=>j-j%5+((j<60?[0,2,1,4,3]:[1,0,3,2,4])[j%5]);
function eachChild(s,last,visit){
 const members=new Uint32Array(s.length);let block=0,inc=0;
 for(let i=0;i<s.length;i++){const f=bits(i,s[i]);block|=f.block;inc|=members[i]=f.inc;}
 if(last>=0)inc&=~(1<<moves[last].axis);
 for(let a=inc&~block;a;a&=a-1){
   const b=a&-a,j=(31-Math.clz32(b))*5;
   for(let k=j;k<j+5;k++){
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
// Unlabeled occupancy hash is an accelerator only. Every matching
// inverse path is checked on the actual labeled rigid state.
const supportDirections=[[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,-1,0],[1,0,1],[1,0,-1],[0,1,1],[0,1,-1],[1,1,1],[1,1,-1],[1,-1,1],[1,-1,-1]];
const hullCache=[];
function hullBin(i,id){
 const row=hullCache[id]??(hullCache[id]=[]);
 if(row[i])return row[i];
 const points=pieces[i].vertices.map(v=>transform(byId[id],v));
 let h=0x811c9dc5,g=0x7f4a7c15;
 for(const d of supportDirections){
   let lo=2e9,hi=-2e9;
   for(const [x,y,z] of points){
     const q=x*d[0]+y*d[1]+z*d[2];
     lo=Math.min(lo,q);hi=Math.max(hi,q);
   }
   const a=Math.round(lo*1e6), b=Math.round(hi*1e6);
   h=Math.imul(Math.imul(h^a,16777619)^b,16777619);
   g=Math.imul(Math.imul(g+b,15731)+a,789221);
 }
 return row[i]=[h,g];
}
function geometryBin(s){
 let h=0,g=0,j=0;
 for(let i=0;i<s.length;i++){
   const [a,b]=hullBin(i,s[i]);h=(h+a)|0;g=(g+b)|0;j^=Math.imul(a,b);
 }
 return h+':'+g+':'+j;
}
let shapes;
function buildShapes(){
 if(shapes)return shapes;
 const s=new Uint32Array(pieces.length),k=geometryBin(s), seen=new Map([[k,[]]]), q=[{s,back:[],last:-1}];
 for(const {s,back,last} of q){
   if(back.length>=3)break;
   eachChild(s,last,(t,j)=>{
     const k=geometryBin(t);
     if(!seen.has(k)){const path=[inverse(j),...back];seen.set(k,path);q.push({s:t,back:path,last:j});}
   });
 }
 return shapes=seen;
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
       const j=5*(31-Math.clz32(a&-a));
       for(let k=j;k<j+5;k++){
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
   const e=poseId(byId[id]).k;
   h+=d;denominator+=e;max=Math.max(max,d,e);
 }
 return {quality:h+unique.size*1.5+n*.1+.29*denominator,lower:max};
};
const poseShapes=[], shapeIds=new Map();
function shapeId(id){
 if(poseShapes[id]!==undefined)return poseShapes[id];
 const {n,k}=poseId(byId[id]), cols=[];
 for(let i=0;i<3;i++){
   const c=n.slice(i*3,i*3+3),sgn=c.find(x=>x!==0n)<0n?-1n:1n;
   cols.push(c.map(x=>x*sgn).join(','));
 }
 const kx=k+':'+cols.sort().join('|');
 if(!shapeIds.has(kx))shapeIds.set(kx,shapeIds.size);
 return poseShapes[id]=shapeIds.get(kx);
}
function shapeRank(s){
 let sum=0, number=0,mismatch=0; const types=new Set(), seen=new Int32Array(carrierCount).fill(-1);
 for(const [i,id] of s.entries()){
   const c=carrierOf[i];
   if(seen[c]<0)seen[c]=id;else if(seen[c]!==id)mismatch++;
   const k=poseId(byId[id]).k;
   if(k){sum+=k;number++;types.add(shapeId(id));}
 }
 return 1.45*sum+.4*number+2.8*types.size+2.2*mismatch;
}
function gateRank(s){
 const groups=new Uint16Array(normals.length);
 let moved=0;
 for(let i=0;i<s.length;i++){
   const q=bits(i,s[i]);moved|=q.inc;
   for(let b=q.block;b;b&=b-1)groups[31-Math.clz32(b&-b)]++;
 }
 let gates=0;
 for(let a=0;a<groups.length;a++)if(moved&(1<<a))gates+=1/(1+groups[a]);
 return shapeRank(s)-21*gates;
}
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
   if(!solved(apply(state,solution)))throw new Error('Flower Copter Plus replay did not solve.');
   return solution;
 };
 const first=target.seen.get(key(initial));if(first)return complete(initial,[],first);
 function finishRegular(s,path){
   if(!s.every(id=>poseId(byId[id]).k===0))return null;
   const head=path.map(j=>moves[j]);
   try {
     const tail=regularSolve(Array.from(s,id=>byId[id]));
     if(!tail)return null;
     const plan=[...head,...tail];
     return solved(apply(state,plan))?plan:null;
   }catch { return null; }
 }
 const ordinary=finishRegular(initial,[]);if(ordinary)return ordinary;
 const configurations=options.beamWidths?.map(width=>({width,geometry:false,limit:30}))??[
   {width:90,geometry:false,limit:30},
   {width:120,geometry:true,limit:37},
   {width:480,geometry:true,limit:48},
   {width:350,geometry:false,limit:30},
   {width:220,geometry:true,gate:true,limit:42},
 ];
 for(const {width,geometry,gate,limit} of configurations){
   const base=initial;
   const geometries=geometry?buildShapes():null;
   let beam=[{s:base,path:[],rank:0}], total=0;
   const seen=new Set([key(base)]);
   for(let depth=0;depth<limit&&beam.length;depth++){
     let ans;
     progress('Looking for aligned cuts · '+total.toLocaleString()+' states checked');
     const next=[], levelSeen=new Set();
     for(const {s,path} of beam) {
       if(eachChild(s,path.at(-1)??-1,(t,j)=>{
         const k=key(t);if(seen.has(k)||levelSeen.has(k))return false;
         levelSeen.add(k);total++;
         const hit=target.seen.get(k);
         if(hit){ans=complete(t,[...path,j],hit);return true;}
         if(t.every(id=>poseId(byId[id]).k===0)){
           ans=finishRegular(t,[...path,j]);
           if(ans)return true;
         }
         const rank=geometry?(gate?gateRank(t):shapeRank(t)):score(t).quality;
         if(geometries&&rank<260){
           const extra=geometries.get(geometryBin(t));
           if(extra?.length){
             const earlier=[...path,j,...extra];
             try{
               const aligned=apply(state,earlier.map(k=>moves[k]));
               if(aligned.every(p=>poseId(p).k===0)){
                 ans=finishRegular(Uint32Array.from(aligned,put),earlier);
                 if(ans)return true;
               }
             }catch{} // A hash hit is never trusted as a legal plan.
           }
         }
         next.push({s:t,path:[...path,j],rank});
       }))return ans;
     }
     next.sort((a,b)=>a.rank-b.rank);
     beam=next.slice(0,width);
     for(const node of beam)seen.add(key(node.s));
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
   if(s.every(id=>poseId(byId[id]).k===0)){const ans=finishRegular(s,path);if(ans){outcome=ans;return true;}}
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
