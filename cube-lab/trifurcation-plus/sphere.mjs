import { normals,A1,A2,center,rotate,unit,dot,cross,scale,add,sub } from '../trifurcation-cube/geometry.mjs';
import { Q,plus,neg,minus,times,over,sign,approximate,qdot,qcross,qscale,qadd,qsub,norm2,norm,fieldSign,cut,xyz,raw,rawOfUnit } from './algebra.mjs';
export { normals,A1,A2,dot,rotate,center,scale,cross,sub,add };
export const depth=.9;
const cutoff=1e-8, z=[Q(),Q(),Q()];
const length2=x=>dot(x,x), dp2=x=>qdot(x,x);
const dotOff=(q,v,h)=>dot(q,v)-h;
function plane(v,h=cut){
 const n=xyz(v);
 return {v,h,n,d:norm*approximate(h)};
}
const inv=p=>plane(p.v.map(neg),neg(p.h));
export const plates=normals.map(v=>plane(rawOfUnit(v)));
const rawX=raw([1,0,0]),rawY=raw([0,1,0]),rawZ=raw([0,0,1]);
const cubic=[rawX,rawY,rawZ];
function onCircleExact(p){
 const v2=dp2(p.v), u=qscale(p.v,over(p.h,v2));
 const radius2=minus(Q(1),times(norm2,dp2(u)));
 return {u,radius2,v2,numU:scale(xyz(u),norm),rr:Math.sqrt(Math.max(0,approximate(radius2))),len2:dot(p.n,p.n)};
}
function onLineExact(a,b){
 const p=a.v,q=b.v,v=qcross(p,q),v2=dp2(v);
 if(!sign(v2))return null;
 const u=qscale(qadd(qscale(qcross(q,v),a.h),qscale(qcross(v,p),b.h)),over(Q(1),v2));
 const b2=over(minus(Q(1),times(norm2,dp2(u))),v2);
 return sign(b2)<0?null:{u,v,b:b2};
}
function constraintSign(p,t){
 const a=minus(qdot(p.v,t.u),p.h),c=qdot(p.v,t.v);
 return fieldSign(a,t.b,c);
}
const numericPoint=t=>{
 const r=Math.sqrt(Math.max(0,approximate(t.b)));
 return add(scale(xyz(t.u),norm),scale(xyz(t.v),r));
};
function candidate(t,planes,active=[]){
 const xyz=numericPoint(t);
 for(const [i,p] of planes.entries()){
   if(active.includes(i))continue;
   const d=dotOff(xyz,p.n,p.d);
   if(d>cutoff || (Math.abs(d)<=cutoff&&constraintSign(p,t)>0))return null;
 }
 return {t,xyz};
}
const negateV=t=>({...t,v:t.v.map(neg)});
function tripleExact(a,b,c){
 const y=qcross(b.v,c.v),z1=qcross(c.v,a.v),x=qcross(a.v,b.v);
 const det=qdot(a.v,y);
 if(!sign(det))return null;
 const u=qscale(qadd(qadd(qscale(y,a.h),qscale(z1,b.h)),qscale(x,c.h)),over(Q(1),det));
 return sign(minus(Q(1),times(norm2,dp2(u))))<0?null:{u,v:z,b:Q()};
}
function region(planes){
 const local=planes.map(p=>onCircleExact(p));
 const vertexPoints=[];
 const append=(t,active)=>{if(t){const c=candidate(t,planes,active);if(c)vertexPoints.push(c);}};
 // Three active planes (interior vertex), two planes and the sphere.
 for(let a=0;a<planes.length;a++)for(let b=a+1;b<planes.length;b++){
   const t=onLineExact(planes[a],planes[b]);
   if(t){append(t,[a,b]);append(negateV(t),[a,b]);}
   for(let c=b+1;c<planes.length;c++)append(tripleExact(planes[a],planes[b],planes[c]),[a,b,c]);
 }
 return {planes,local,vertexPoints};
}
function extremum(r,query){
 const {n,d}=query;
 let hi=false,lo=false;
 function consider(point,exact,active=-1){
   let t;
   for(const [i,p] of r.planes.entries()){
     if(i===active)continue;
     const dif=dotOff(point,p.n,p.d);
     if(dif>cutoff || (Math.abs(dif)<=cutoff&&constraintSign(p,t??=exact())>0))return;
   }
   const h=dotOff(point,n,d),sgn=Math.abs(h)>cutoff?Math.sign(h):constraintSign(query,t??exact());
   hi||=sgn>0;lo||=sgn<0;
 }
 for(const {xyz,t} of r.vertexPoints){
    const h=dotOff(xyz,n,d),sgn=Math.abs(h)>cutoff?Math.sign(h):constraintSign(query,t);
    hi||=sgn>0;lo||=sgn<0;
    if(hi&&lo)return -1;
 }
 for(const dir of [1,-1]){
   if((dir===1&&hi)||(dir<0&&lo))continue;
   const desired=scale(n,dir);
   const exactDir=()=>dir>0?query.v:query.v.map(neg);
   consider(unit(desired),()=>{const v=exactDir();return {u:z,v,b:over(Q(1),dp2(v))};});
   for(const [i,p] of r.planes.entries()){
     if((dir>0&&hi)||(dir<0&&lo))break;
     const {numU,rr,len2,u,radius2,v2}=r.local[i];
     if(sign(radius2)<0)continue;
     let w=sub(desired,scale(p.n,dot(desired,p.n)/len2)), mode=0;
     if(length2(w)<1e-18){
       // If another plane restricts this circle then a precomputed arc
       // endpoint already supplies the constant value of this objective.
       w=cross(p.n,[1,0,0]);mode=1;
       if(length2(w)<1e-18){w=cross(p.n,[0,1,0]);mode=2;}
     }
     consider(add(numU,scale(unit(w),rr)),()=>{
       const q=exactDir(), v=mode?qcross(p.v,mode===1?rawX:rawY):qsub(q,qscale(p.v,over(qdot(q,p.v),v2)));
       return {u,v,b:over(radius2,dp2(v))};
     },i);
   }
   if(hi&&lo)return -1;
 }
 return Number(hi);
}
// Maintain exact continuum regions. Retain a clipping plane only if it
// removes positive volume, so each cell has a few active constraints.
const partition=(cells,p)=>cells.flatMap(r=>{
 const t=extremum(r,p);
 return t<0?[region([...r.planes,inv(p)]),region([...r.planes,p])]:[r];
});
let cells=[region([])];
for(const p of plates)cells=partition(cells,p);
export const baseCount=cells.length;
cells.forEach((r,i)=>{r.carrier=i;});
// The reference selectively fragments the two pieces containing these
// probes, not all pieces along the two extra planes. Take all 24 cube
// orientations by composing the six quarter-turn blocks in the archive
// and transform the probes/planes back to the original body coordinates.
const north=plane(raw([-1,0,[2,1]]),times(cut,Q(1,1)));
const diag=plane(raw([1,-1,[2,2]]),times(cut,Q(2,1)));
const probes=[[-.7,0,.7],[.53,-.53,.6]];
const x=[1,0,0],y=[0,1,0],zv=[0,0,1];
let orientation=[x,y,zv];
const transpose=(m,p)=>m.map(q=>dot(q,p));
const qtranspose=(m,p)=>m.map(v=>v.reduce((s,x,i)=>plus(s,times(Q(Math.round(x)),p[i])),Q()));
let fragments=0;
const lockedSeed=(p,r)=>r.planes.every(h=>dotOff(p,h.n,h.d)<cutoff);
for(let i=0;i<6;i++){
 for(let j=0;j<4;j++){
   const a=probes.map(p=>transpose(orientation,p));
   const found=cells.filter(r=>a.some(p=>lockedSeed(p,r)));
   const pp=[north,diag].map(h=>plane(qtranspose(orientation,h.v),h.h));
   cells=cells.flatMap(r=>{
     if(!found.includes(r))return [r];
     let rules=[r];for(const p of pp)rules=partition(rules,p);
     fragments+=rules.length-1;
     rules.forEach(q=>{q.carrier=r.carrier;});
     return rules;
   });
   orientation=orientation.map(v=>rotate(v,zv,Math.PI/2).map(Math.round));
 }
 orientation=orientation.map(v=>rotate(v,i%2===0?x:y,Math.PI/2).map(Math.round));
}
export const addedParts=fragments;
export const regions=cells;
export const carrierOf=cells.map(r=>r.carrier);
const rotations=[];
for(const p of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
 const sign=p.reduce((s,a,i)=>s*p.slice(i+1).reduce((x,b)=>x*(a>b?-1:1),1),1);
 for(const a of [-1,1])for(const b of [-1,1])rotations.push([p,[a,b,a*b*sign]]);
}
const transfer=(p,[indices,sgn],flip)=>indices.map((j,i)=>sgn[i]<0?flip(p[j]):p[j]);
const classes=new Map();
const regionClass=cells.map(r=>{
 let best,transformation;
 for(const m of rotations){
   const k=r.planes.map(h=>transfer(h.v,m,neg).map(x=>x.join('/')).join(',')+':'+h.h.join('/')).sort().join('|');
   if(best===undefined||k<best){best=k;transformation=m;}
 }
 let entry=classes.get(best);
 if(!entry){
   const representative=region(r.planes.map(h=>plane(transfer(h.v,transformation,neg),h.h)));
   entry={representative,memo:new Map()};classes.set(best,entry);
 }
 return {transformation,entry};
});
export const classCount=classes.size;
export function classify(i,n,getRaw,axis){
 const {transformation,entry}=regionClass[i];
 // First index by a cheap numerical bin, but an exact normal guards every
 // cached classification. Identical bins cannot merge different cut states.
 const v=transfer(n,transformation,x=>-x),signature=v.map(x=>Math.round(x*1e8)).join(',');
 const exact=()=>transfer(getRaw(),transformation,neg);
 let e=entry.memo.get(signature);
 if(e){
   const key=exact().map(q=>q.join('/')).join(',');
   const t=e.get(key);if(t!==undefined)return t;
 }
 const q=exact(), key=q.map(v=>v.join('/')).join(',');
 const h=plates[axis].h,d=plates[axis].d;
 const t=extremum(entry.representative,{n:v,d,h,v:q});
 if(!e){e=new Map();entry.memo.set(signature,e);}
 e.set(key,t);
 return t;
}
