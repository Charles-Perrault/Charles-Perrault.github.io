import {pieces,normals,rotate,center,scale,add,sub,cross,dot} from './geometry.mjs';import {home,capture,moves,turn,apply,poseId,transform,solved,reverse} from './model.mjs';
import {identity,rotateExact,rightRotate} from './exact.mjs';

const geomCenter=({faces,center:o})=>{
 let w=0,c=[0,0,0];
 for(const {points} of faces)for(let i=1;i+1<points.length;i++){
   const a=points[0],b=points[i],d=points[i+1],m=Math.abs(dot(sub(a,o),cross(sub(b,o),sub(d,o))));
   w+=m;c=add(c,scale(add(add(add(a,b),d),o),m/4));
 }
 return scale(c,1/w);
};
const coord=p=>p.map(x=>Math.round(x*1000003+.1234567)).join(':');
const centroids=pieces.map(geomCenter);
const addr=new Map(centroids.map((c,i)=>[coord(c),i]));
const word=moves.filter((m,i)=>m.axis<12?i%5===0:i%5<2);
const coeff=word.map(m=>{
 const h=home(),cap=new Set(capture(h,m.axis));
 return Uint16Array.from(centroids,(c,j)=>{
   if(!cap.has(j))return j;
   const t=x=>rotate(x,normals[m.axis],m.angle), s=addr.get(coord(t(c)));
   if(s===undefined)throw Error('unmatched '+JSON.stringify([m,j,c,t(c)]));
   return s;
 });
});
const ids=Uint16Array.from(centroids,(_,i)=>i), comp=(a,b)=>a.map(x=>b[x]),inv=a=>{const b=a.slice();a.forEach((x,i)=>b[x]=i);return b;};
const orbitOf=ids.map(()=>65535),orbits=[];
for(let i=0;i<ids.length;i++)if(orbitOf[i]===65535){
 const set=new Set([i]);for(const k of set)for(const m of coeff)set.add(m[k]);
 for(const k of set)orbitOf[k]=orbits.length;
 orbits.push([...set]);
}

import seeds from './seeds.mjs';
const from=w=>w.reduce((p,j)=>comp(p,coeff[j]),ids);
const parity=(p,points)=>{
 let n=0;const seen=new Set();
 for(const i of points){
   if(seen.has(i))continue;
   let j=i;while(!seen.has(j)){seen.add(j);j=p[j];n^=Number(j!==i);}
 }
 return n;
};
const sign=p=>orbits.reduce((z,o,i)=>z|parity(p,o)<<i,0);
const signs=new Map([[0,[]]]),q=[0];
for(const m of q)coeff.forEach((p,j)=>{
 const s=m^sign(p);if(!signs.has(s)){signs.set(s,[...signs.get(m),j]);q.push(s);}
});
const pureWord=([s,n])=>{
 let out=[];
 for(let i=0;i<n;i++)for(const x of s){if(x===out.at(-1))out.pop();else out.push(x);}
 return out;
};
function tuple(o,w,nary=3){
 const n=o.length,index=new Map(o.map((x,i)=>[x,i]));
 const pack=a=>a.reduce((z,p)=>z*n+index.get(p),0);
 const cache=new Int32Array(n**nary).fill(-2),via=new Int16Array(n**nary),q=[];
 const push=(k,p,j)=>{if(cache[k]!==-2)return;cache[k]=p;via[k]=j;q.push(k);};
 const choices=[w,w.slice().reverse()];
 choices.forEach((w,j)=>{
   const p=from(w),s=o.filter(x=>p[x]!==x);
   if(s.length!==3||p[p[p[s[0]]]]!==s[0])throw Error('Little Chop seed does not isolate a 3-cycle.');
   for(const i of s)push(pack([i,p[i],p[p[i]]]),-1,j);
 });
 const tables=coeff.map(p=>o.map(x=>index.get(p[x])));
 for(let i=0;i<q.length;i++){
   const k=q[i],x=Math.floor(k/n**2),y=Math.floor(k/n)%n,z=k%n;
   for(let j=0;j<tables.length;j++){const p=tables[j];push((p[x]*n+p[y])*n+p[z],k,j);}
 }
 if(q.length!==n*(n-1)*(n-2))throw Error('Incomplete Little Chop conjugation.');
 return (...a)=>{
   let k=pack(a),d=cache[k],path=[];
   if(d===-2)throw Error('No Little Chop conjugation.');
   while(d>=0){path.push(via[k]);k=d;d=cache[k];}
   return [...path,...choices[via[k]],...path.reverse()];
 };
}
let built;
function prepare(){
 if(built)return built;
 const order=[2,0,1,3,4,5,6];
 const tables=order.map((k,j)=>{
   const source=k===2?[[0,1],2]:seeds[k];
   const w=pureWord(source),p=from(w);
   if(p.some((x,i)=>order.slice(0,j).includes(orbitOf[i])&&x!==i))throw Error('Little Chop seed affects earlier slots.');
   return {k,search:tuple(orbits[k],w)};
 });
 return built=tables;
}
export function place(state){
 if(!state.every(p=>poseId(p).k===0))return null;
 let p=Uint16Array.from(centroids,(c,i)=>addr.get(coord(transform(state[i],c)))??65535);
 if(p.includes(65535)||new Set(p).size!==p.length||p.some((v,i)=>orbitOf[v]!==orbitOf[i]))return null;
 const plan=[];
 const add=w=>{
   p=comp(p,from(w));for(const x of w){if(x===plan.at(-1))plan.pop();else plan.push(x);}
 };
 const clear=signs.get(sign(p));if(!clear)return null;add(clear);
 prepare().forEach(({k,search})=>{
  const or=orbits[k];
  or.forEach((target,i)=>{
    if(p[target]===target)return;
    const from=p[target],other=p[from]!==target?p[from]:or.slice(i+1).find(x=>x!==from&&p[x]!==x);
    if(other===undefined)throw Error('Little Chop orbit is unexpectedly odd.');
    add(search(from,target,other));
  });
 });
 const out=plan.map(j=>word[j]),dest=apply(state,out);
 return {dest,plan:out};
}
export const describe=s=>orbits.map(o=>o.flatMap(i=>s[i]===home()[i]?[]:[[i,centroids[i],poseId(s[i]).n.map(String)]]));
const mod=(x,n)=>(x%n+n)%n;
const cube=new Set([identity]);
for(const x of cube)for(let a=0;a<4;a++)cube.add(rotateExact(x,a,0));
const rotorSets=[orbits[6],orbits[5]];
function tangent(i){
 const v=[0,0,0],p=centroids[i],k=p.findIndex(x=>Math.abs(x)>1e-7);
 v[k]=Math.sign(p[k]);return sub(v,scale(p,dot(v,p)/dot(p,p)));
}
function angle(v,u,n){return Math.atan2(dot(cross(v,u),n)/Math.hypot(...n),dot(v,u));}
const rotorPoses=rotorSets.map((o,k)=>o.map(i=>{
 const p=centroids[i],v=tangent(i),n=k+2, res=Array(n);
 for(const r of cube){
  if(addr.get(coord(transform(r.pose,p)))===i)res[mod(Math.round(angle(v,transform(r.pose,v),p)*n/(2*Math.PI)),n)]=r.pose;
 }
 if(res.filter(Boolean).length!==n)throw Error('Unexpected Little Chop rotor symmetries.');
 return res;
}));
const phases=(s,k)=>rotorSets[k].map((i,j)=>rotorPoses[k][j].indexOf(s[i]));
export function echelon(rows,n,size){
 const pivot=[];
 let rank=0;
 rows.forEach((v,i)=>{
   const c=Array(rows.length).fill(0);c[i]=1;v=v.slice();
   for(let j=0;j<size;j++){
     if(!v[j])continue;const r=pivot[j];
     if(r){
       const t=v[j];v=v.map((x,k)=>mod(x-t*r.v[k],n));c.forEach((x,k)=>c[k]=mod(x-t*r.c[k],n));
     }else{
       if(v[j]===2){v=v.map(x=>mod(2*x,n));c.forEach((x,k)=>c[k]=mod(2*x,n));}
       pivot[j]={v,c};rank++;break;
     }
   }
 });
 return {rank,solve(x){
   const out=Array(rows.length).fill(0);x=x.slice();
   for(let j=0;j<size;j++){
     const t=x[j];if(!t)continue;const r=pivot[j];if(!r)return null;
     x=x.map((v,k)=>mod(v-t*r.v[k],n));out.forEach((v,k)=>out[k]=mod(v+t*r.c[k],n));
   }
   return out;
 }};
}
const positionOrder=p=>{
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 const seen=new Set();let mult=1;
 for(let i=0;i<p.length;i++)if(!seen.has(i)){
   let n=0,j=i;while(!seen.has(j)){seen.add(j);j=p[j];n++;}
   mult=mult*n/gcd(mult,n);
 }
 return mult;
};
let finished;
function orientation(){
 if(finished)return finished;
 const bank=[];let a,b;
 const rank=()=>{
   a=echelon(bank.map(x=>x.f),2,8);
   b=echelon(bank.map(x=>x.t.map(x=>mod(2*x,3))),3,4);
 };
 rank();
 const local=rotorSets.map(o=>coeff.map(p=>o.map(i=>o.indexOf(p[i]))));
 const seeds=[[ [2,0,1,2,0,2,0,1,0,2,1],12 ],[ [1,0,2,3],40 ]];
 for(const spec of seeds){
   const src=pureWord(spec),initial=apply(home(),src.map(j=>word[j]));
   if(from(src).some((x,i)=>x!==i))throw Error('Little Chop orientation seed moves a piece.');
   const start={f:phases(initial,0),t:phases(initial,1),setup:[]};
   const queue=[start],visited=new Set([start.f.join()+':'+start.t.join()]);
   for(const {f,t,setup} of queue){
     const moves=[...setup.slice().reverse(),...src,...setup].map(j=>word[j]);
     const n=bank.length, oldA=a.rank,oldB=b.rank;
     bank.push({f,t,moves});rank();
     if(a.rank===oldA&&b.rank===oldB){bank.length=n;rank();}
     if(a.rank===7&&b.rank===3)break;
     for(let j=0;j<word.length;j++){
       const advance=(v,k)=>{const p=v.slice();v.forEach((x,i)=>{p[local[k][j][i]]=x;});return p;};
       const fx=advance(f,0),tx=advance(t,1),key=fx.join()+':'+tx.join();
       if(!visited.has(key)){visited.add(key);queue.push({f:fx,t:tx,setup:[...setup,j]});}
     }
   }
 }
 if(a.rank!==7||b.rank!==3)throw Error('Little Chop orientation span is incomplete.');
 return finished={a,b,bank};
}
export const ranks=()=>{const {a,b}=orientation();return [a.rank,b.rank];};
export function regularSolve(input){
 const p=place(input);
 if(!p)return null;
 if(solved(p.dest))return p.plan;
 const {a,b,bank}=orientation(),f=phases(p.dest,0),t=phases(p.dest,1);
 const x=a.solve(f),y=b.solve(t.map(v=>mod(-v,3)));
 if(!x||!y)return null;
 const out=p.plan.slice();
 for(let j=0;j<bank.length;j++){
   const m=(3*x[j]+2*y[j])%6,w=bank[j].moves;
   if(m<=3)for(let k=0;k<m;k++)out.push(...w);
   else for(let k=0,r=reverse(w);k<6-m;k++)out.push(...r);
 }
 return solved(apply(input,out))?out:null;
}
const flipDelta=[], twistDelta=[];
for(const [j,m] of word.entries()){
 const s=turn(home(),m);
 flipDelta.push(rotorSets[0].reduce((sum,i)=>sum^Number(dot(tangent(coeff[j][i]),transform(s[i],tangent(i)))<0),0));
 twistDelta.push(rotorSets[1].reduce((sum,i)=>sum+Math.round(angle(tangent(coeff[j][i]),transform(s[i],tangent(i)),centroids[coeff[j][i]])*3/(2*Math.PI)),0));
}
if(twistDelta.some(x=>mod(x,3)!==0)||!word.every((_,j)=>flipDelta[j]===parity(coeff[j],orbits[2])))
 throw Error('Little Chop ordinary orientation invariant budget was incorrect.');
