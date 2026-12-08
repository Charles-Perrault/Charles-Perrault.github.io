export {key,dot} from './geometry.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';
import {axes,faces,pieces,planeCuts,geometryCounts,key,dot,eps} from './geometry.mjs';
export {axes,faces,pieces,planeCuts,geometryCounts};
export const moves=axes.flatMap((n,axis)=>[[0,2],[1],[4,6],[5]].flatMap((layers,group)=>[1,-1].map((steps,i)=>({
  n,axis,group,layers,steps,label:"A B C D E F".split(" ")[axis]+["− Ring","− Cap","+ Ring","+ Cap"][group]+(i?"′":""),angle:steps*2*Math.PI/5,inverse:axis*8+group*2+(i^1)
}))));
const frames=[[1,0,0,0]],loc=new Map([[key(frames[0]),0]]);
for(const p of frames)for(const {n,angle} of moves){
 const q=product(qangle(n,angle),p),k=key(q);
 if(!loc.has(k)){loc.set(k,frames.length);frames.push(q);}
 if(frames.length>60)throw Error('Unexpected dodecahedral rotation group.');
}
if(frames.length!==60)throw Error('Unexpected dodecahedral rotation group.');
export const multiply=frames.map(a=>frames.map(b=>loc.get(key(product(a,b)))));
const rot=moves.map(({n,angle})=>loc.get(key(qangle(n,angle))));
export const poseVector=(p,i)=>transform(p,frames[i]);
const layers=coords=>planeCuts.filter(d=>coords>d+eps).length;
export const signatures=pieces.map(p=>frames.map((_,i)=>{
 const v=poseVector(p.center,i),n=p.circle?poseVector(p.faces[0].normal,i):null;
 return axes.map(a=>layers(dot(a,v))).join('')+(n?':'+key(n):'');
}));
export const signatureIndex=new Map(signatures.map((p,i)=>[p[0],i]));
if(signatureIndex.size!==pieces.length)throw Error('Two Circle Master Kilominx cells have the same physical address.');
export const slotAt=signatures.map(row=>Int16Array.from(row,x=>signatureIndex.get(x)??-1));
const affected=(s,m)=>m.layers.includes(Number(s[m.axis]));
export const home=()=>pieces.map(()=>0);
export const colorSlots=pieces.flatMap((p,i)=>p.faces.some(f=>f.color!==null)?[i]:[]);
export const solved=s=>colorSlots.every(i=>s[i]===0);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every((q,i)=>Number.isInteger(q)&&q>=0&&q<60&&slotAt[i][q]>=0)&&
 new Set(s.map((q,i)=>slotAt[i][q])).size===pieces.length;
export const moving=(s,i)=>{
 const m=moves[i];
 return m?s.map((o,j)=>affected(signatures[j][o],m)):null;
};
export function turn(s,i){
 const m=moves[i];
 if(!m)return null;
 return s.map((o,j)=>affected(signatures[j][o],m)?multiply[rot[i]][o]:o);
}
const tags=[];
for(const [i,p] of pieces.entries())for(const [j,m] of moves.entries())
 if(affected(signatures[i][0],m)&&slotAt[i][rot[j]]<0)tags.push([i,j,signatures[i][0],signatures[i][rot[j]]]);
if(tags.length)throw Error('A retained Cell did not close under the archived band turns.');
export const canTurn=(_,i)=>Boolean(moves[i]);
export const legal=()=>moves.map((_,i)=>i);
