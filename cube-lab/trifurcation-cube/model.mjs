import { normals,depth,A1,A2,rotate,dot,pieces } from './geometry.mjs';
import { identity,exactOf,rotateExact,encodePose,decodePose,exactSide } from './exact.mjs';
export const poseId=exactOf;
export { normals,depth,pieces,A1,A2,dot,rotate };
const basis=identity.pose,EPS=2e-7;
export const transform=(m,p)=>basis.map((_,i)=>p[0]*m[0][i]+p[1]*m[1][i]+p[2]*m[2][i]);
export const home=()=>pieces.map(()=>basis);
const detents=[A1,A2,-A2,-A1];
export const angleOptions=detents;
export const moves=normals.flatMap((_,axis)=>detents.map(angle=>({axis,angle})));
const cache=new WeakMap();
export function sideOf(pose,i,axis){
 let cachePart=cache.get(pose);
 if(!cachePart){cachePart=[];cache.set(pose,cachePart);}
 let row=cachePart[i];if(!row)row=cachePart[i]=new Int8Array(normals.length).fill(-2);
 let side=row[axis];
 if(side!==-2)return side;
 let low=false,high=false;
 const local=pose.map(v=>dot(normals[axis],v));
 for(const [j,p] of pieces[i].vertices.entries()){
   const g=dot(p,local)-depth;
   const h=Math.abs(g)<1e-6?exactSide(pose,i,j,axis):Math.sign(g);
   if(h>0)high=true;if(h<0)low=true;
 }
 return row[axis]=low&&high?-1:Number(high);
}
export function capture(state,axis){
 if(!normals[axis])throw new Error('Not a Trifurcation axis.');
 const cap=[];
 for(let i=0;i<pieces.length;i++){
   const side=sideOf(state[i],i,axis);
   if(side<0)return null;
   if(side>0)cap.push(i);
 }
 return cap.length?cap:null;
}
const rotations=new WeakMap();
export function turn(state,m,members=capture(state,m.axis)){
 const code=detents.findIndex(a=>Math.abs(m.angle-a)<EPS);
 if(code<0||!members)throw new Error('That Trifurcation cut is blocked.');
 const id=m.axis*4+code, out=state.slice();
 for(const i of members){
   const pose=state[i];let table=rotations.get(pose);
   if(!table){table=[];rotations.set(pose,table);}
   out[i]=table[id]??(table[id]=rotateExact(exactOf(pose),id).pose);
 }
 return out;
}
export const apply=(s,w)=>w.reduce((a,m)=>turn(a,m),s);
export const reverse=w=>w.slice().reverse().map(({axis,angle})=>({axis,angle:-angle}));
export const solved=s=>s.every(p=>poseId(p).id===0);
export const key=s=>s.map(p=>poseId(p).id).join('.');
export function available(s){
 return normals.flatMap((_,axis)=>capture(s,axis)?[axis]:[]);
}
export function scramble(s,n=10,rng=Math.random){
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
 if(!Array.isArray(s)||s.length!==pieces.length)throw new Error('Wrong number of Trifurcation poses.');
 return s.map(decodePose);
}
