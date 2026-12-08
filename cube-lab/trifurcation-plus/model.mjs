import { normals,depth,A1,A2,rotate,dot,plates,regions,classify } from './sphere.mjs';
import { Q,qdot,xyz } from './algebra.mjs';
import { identity,exactOf,rotateExact,encodePose,decodePose } from '../trifurcation-cube/exact.mjs';
export { normals,depth,A1,A2,dot,rotate };
export const pieces=regions;
export const poseId=exactOf;
const basis=identity.pose;
export const transform=(m,p)=>basis.map((_,i)=>p[0]*m[0][i]+p[1]*m[1][i]+p[2]*m[2][i]);
export const home=()=>regions.map(()=>basis);
export const angleOptions=[A1,A2,-A2,-A1];
export const moves=normals.flatMap((_,axis)=>angleOptions.map(angle=>({axis,angle})));
const sides=new WeakMap(),vectors=new WeakMap();
export function sideOf(pose,i,axis){
 let rows=sides.get(pose);if(!rows){rows=[];sides.set(pose,rows);}
 let row=rows[i];if(!row)row=rows[i]=new Int8Array(normals.length).fill(-2);
 if(row[axis]!==-2)return row[axis];
 let vecs=vectors.get(pose);if(!vecs){vecs=[];vectors.set(pose,vecs);}
 let x=vecs[axis];
 if(!x){
   const p=plates[axis],n=pose.map(col=>dot(col,p.n));let q;
   x=vecs[axis]={n,raw(){
     if(!q){
       const {e,n}=exactOf(pose);
       q=Array.from({length:3},(_,i)=>qdot(n.slice(i*3,i*3+3).map(([a,b])=>Q(a,b,1n<<BigInt(e))),p.v));
     }
     return q;
   }};
 }
 return row[axis]=classify(i,x.n,x.raw,axis);
}
export function capture(s,axis){
 if(!normals[axis])throw new Error('Unknown cut.');
 const cap=[];
 for(let i=0;i<regions.length;i++){
   const side=sideOf(s[i],i,axis);
   if(side<0)return null;
   if(side>0)cap.push(i);
 }
 return cap.length?cap:null;
}
const rotations=new WeakMap();
export function turn(s,m,members=capture(s,m.axis)){
 const code=angleOptions.findIndex(a=>Math.abs(m.angle-a)<1e-8);
 if(code<0||!members)throw new Error('That Trifurcation Plus cut is blocked.');
 const id=m.axis*4+code,out=s.slice();
 for(const i of members){
   const pose=s[i];let table=rotations.get(pose);
   if(!table){table=[];rotations.set(pose,table);}
   out[i]=table[id]??(table[id]=rotateExact(exactOf(pose),id).pose);
 }
 return out;
}
export const apply=(s,w)=>w.reduce((a,m)=>turn(a,m),s);
export const reverse=w=>w.slice().reverse().map(({axis,angle})=>({axis,angle:-angle}));
export const solved=s=>s.every(p=>exactOf(p).id===0);
export const key=s=>s.map(p=>exactOf(p).id).join('.');
export function available(s){return normals.flatMap((_,axis)=>capture(s,axis)?[axis]:[]);}
export function scramble(s,n=14,rng=Math.random){
 const word=[];
 for(let i=0;i<n;i++){
   const a=available(s).filter(x=>x!==word.at(-1)?.axis);if(!a.length)break;
   const m={axis:a[Math.floor(rng()*a.length)],angle:angleOptions[Math.floor(rng()*4)]};
   s=turn(s,m); word.push(m);
 }
 return word;
}
export const serialize=s=>s.map(encodePose);
export function deserialize(s){
 if(!Array.isArray(s)||s.length!==pieces.length)throw new Error('Wrong number of Trifurcation Plus poses.');
 return s.map(decodePose);
}
