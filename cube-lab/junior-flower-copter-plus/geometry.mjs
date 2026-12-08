import { add,sub,cross,dot,scale } from '../shape-mods/geometry.mjs';
export { add,sub,cross,dot,scale };
export const unit=p=>scale(p,1/Math.hypot(...p));
export const center=points=>scale(points.reduce(add,[0,0,0]),1/points.length);
export const rotate=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));
export const axes=[];
for(let i=0;i<3;i++)for(const a of [-1,1])for(const b of [-1,1]){
 const v=[a,b,0];axes.push(v.slice(i).concat(v.slice(0,i)));
}
for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])axes.push([a,b,c]);
axes.push([1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]);
export const normals=axes.map(unit);
export const planes=normals.map((n,i)=>({n,d:i<12?.90:i<20?.91:.77}));
export const angle=(axis,direction)=>axis<12?Math.PI:axis<20?direction*2*Math.PI/3:direction*Math.PI/2;
const dot2=(p,q)=>p.reduce((s,x,i)=>s+x*q[i],0);
// Enumerate each cell via its cap center or the four open sectors at each crossing.
const maskSet=new Set([0]);
const sample=p=>maskSet.add(planes.reduce((s,{n,d},i)=>dot2(n,p)>d?s|(1<<i):s,0));
for(const a of planes)sample(a.n);
for(let i=0;i<planes.length;i++)for(let j=0;j<i;j++){
 const {n:a,d:x}=planes[i],{n:b,d:y}=planes[j],c=dot2(a,b),r=1-c*c;
 if(r<1e-10)continue;
 const mid=add(scale(a,(x-c*y)/r),scale(b,(y-c*x)/r)),h=1-dot2(mid,mid);
 if(h<=0)continue;
 const u=unit(cross(a,b));
 for(const t of [-1,1]){
   const p=add(mid,scale(u,t*Math.sqrt(h)));
   const A=sub(a,scale(p,x)),B=sub(b,scale(p,y)),aa=dot2(A,A),bb=dot2(B,B),ab=dot2(A,B),dd=aa*bb-ab*ab;
   for(const sa of [-1,1])for(const sb of [-1,1]){
     const v=add(scale(A,(sa*bb-sb*ab)/dd),scale(B,(sb*aa-sa*ab)/dd));
     sample(unit(add(p,scale(v,1e-5))));
   }
 }
}
export const info=[...maskSet].sort((a,b)=>a-b).map(mask=>({mask}));
export const slotFor=new Map(info.map(({mask},i)=>[mask,i]));
export const basis=[[1,0,0],[0,1,0],[0,0,1]];
export const transform=(m,p)=>basis.map((_,i)=>p[0]*m[0][i]+p[1]*m[1][i]+p[2]*m[2][i]);
export const rotateBasis=(a,d)=>basis.map(p=>rotate(p,normals[a],angle(a,d)).map(x=>Math.round(x)||0));
export const moveDefs=axes.flatMap((_,axis)=>(axis<12?[1]:[1,-1]).map(direction=>({axis,direction})));
const records=[],at=new Map();
function intern(m){
 const key=m.flat().join(',');
 if(!at.has(key)){at.set(key,records.length);records.push(m);}
 return at.get(key);
}
intern(basis);
export const rotor=moveDefs.map(({axis,direction})=>{
 const matrix=rotateBasis(axis,direction);
 return {matrix,axis,direction,pose:intern(matrix)};
});
const touch=[];
for(let i=0;i<records.length;i++){
 const m=records[i];
 touch.push(rotor.map(({matrix})=>intern(m.map(p=>transform(matrix,p)))));
}
export const orientations=records;
const axisId=new Map(axes.map((a,i)=>[a.join(','),i]));
export const poseSlot=records.map(m=>Uint8Array.from(info,({mask})=>{
 let next=0;
 for(let i=0;i<axes.length;i++)if(mask&(1<<i)){
    const j=axisId.get(transform(m,axes[i]).join(','));
    next|=1<<j;
 }
 const id=slotFor.get(next);
 if(id===undefined)throw Error('A Junior Flower Plus slot did not close under cube rotations.');
 return id;
}));
export const transition=touch;
