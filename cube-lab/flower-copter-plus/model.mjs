import { normals,depths,J,rotate,dot,pieces } from './geometry.mjs';
import { identity,exactOf,rotateExact,encodePose,decodePose,exactLocal,exactLocalSide } from './exact.mjs';
export const poseId=exactOf;
export { normals,depths,pieces,J,dot,rotate };
const basis=identity.pose,EPS=2e-7;
export const transform=(m,p)=>basis.map((_,i)=>p[0]*m[0][i]+p[1]*m[1][i]+p[2]*m[2][i]);
export const home=()=>pieces.map(()=>basis);
const edge=[Math.PI,J,-J,Math.PI-J,J-Math.PI], corner=[2*Math.PI/3,-2*Math.PI/3,Math.PI/3,-Math.PI/3,Math.PI];
export const angles=axis=>axis<12?edge:corner;
export const moves=normals.flatMap((_,axis)=>angles(axis).map(angle=>({axis,angle})));
const cache=new WeakMap(), localCache=new Map();
export function sideOf(pose,i,axis){
 let row=cache.get(pose);if(!row){row=[];cache.set(pose,row);}
 let entry=row[axis];
 if(!entry){
   const local=exactLocal(pose,axis);
   entry=localCache.get(local.key);
   if(!entry){entry={local,byPiece:new Int8Array(pieces.length).fill(-2)};localCache.set(local.key,entry);}
   row[axis]=entry;
 }
 if(entry.byPiece[i]!==-2)return entry.byPiece[i];
 let low=false,high=false;
 for(const [j,p] of pieces[i].vertices.entries()){
   const g=dot(p,entry.local.n)-1.3;
   const h=Math.abs(g)<1e-6?exactLocalSide(entry.local,i,j):Math.sign(g);
   if(h>0)high=true;if(h<0)low=true;
   if(high&&low)break;
 }
 return entry.byPiece[i]=low&&high?-1:Number(high);
}
export function capture(state,axis){
 if(!normals[axis])throw new Error('Not a Flower Copter Plus axis.');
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
 const code=angles(m.axis).findIndex(a=>Math.abs(m.angle-a)<EPS);
 if(code<0||!members)throw new Error('That Flower Copter Plus cut is blocked.');
 const id=m.axis*5+code, out=state.slice();
 for(const i of members){
   const pose=state[i];let table=rotations.get(pose);
   if(!table){table=[];rotations.set(pose,table);}
   out[i]=table[id]??(table[id]=rotateExact(exactOf(pose),m.axis,code).pose);
 }
 return out;
}
export const apply=(s,w)=>w.reduce((a,m)=>turn(a,m),s);
export const invert=({axis,angle})=>({axis,angle:angle===Math.PI?Math.PI:-angle});
export const reverse=w=>w.slice().reverse().map(invert);
export const solved=s=>s.every(p=>poseId(p).id===0);
export const key=s=>s.map(p=>poseId(p).id).join('.');
export function available(s){
 return normals.flatMap((_,axis)=>capture(s,axis)?[axis]:[]);
}
export function scramble(s,n=16,rng=Math.random,style="mixed"){
 const word=[];
 for(let i=0;i<n;i++){
   const a=available(s).filter(x=>x!==word.at(-1)?.axis);if(!a.length)break;
   const axis=a[Math.floor(rng()*a.length)];
   const options=style==="ordinary"?angles(axis).slice(0,axis<12?1:2):angles(axis);
   const m={axis,angle:options[Math.floor(rng()*options.length)]};
   s=turn(s,m); word.push(m);
 }
 return word;
}

export const serialize=s=>s.map(encodePose);
export function deserialize(s){
 if(!Array.isArray(s)||s.length!==pieces.length)throw new Error('Wrong number of Flower Copter Plus poses.');
 return s.map(decodePose);
}
