import {average,describe,dot,key,rotate,scale,split,sub,unit,cross} from '../hexashift/solid.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';
export {transform};

const S2=Math.sqrt(5),H2=Math.sqrt((5+S2)/2)/6,H=H2*(S2-1)/2,R2=(1+S2)/6,D=(S2+3)/12;
export const axes=Array.from({length:5},(_,i)=>{
  const a=i*2*Math.PI/5;return {n:[Math.sin(a),Math.cos(a),0],label:'ABCDE'[i],id:i};
});
const ring=(radius,z)=>axes.map(({n})=>[radius*n[0],radius*n[1],z]);
const bottom=ring(1,-H),top=ring(1,H),tail=ring(R2,-H2),head=ring(R2,H2);
const polygon=(points,color)=>{
  let n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
  if(dot(n,average(points))<0){points.reverse();n=scale(n,-1);}
  return {points,normal:n,color};
};
const shell=describe([polygon(head,6),polygon(tail,5),...axes.flatMap((_,i)=>{
 const j=(i+1)%5;
 return [polygon([bottom[i],bottom[j],top[j],top[i]],i),
   polygon([top[i],top[j],head[j],head[i]],6),
   polygon([bottom[i],bottom[j],tail[j],tail[i]],5)];
})]);
export const pieces=axes.reduce((parts,{n})=>parts.flatMap(body=>split(body,n,-D)),[shell])
  .map((p,id)=>({...p,id,center:average(p.vertices)}));
export const moves=axes.flatMap(({n,label,id:axis})=>[1,-1,2].map((turn,idx)=>(
  {n,label:label+' '+turn*90+'°',axis,turn,inverse:axis*3+[1,0,2][idx],angle:Math.PI/2*turn})));
export const home=()=>pieces.map(()=>[1,0,0,0]);
export const solved=s=>s.every(q=>Math.abs(q[0])>1-1e-12);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every(q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.abs(Math.hypot(...q)-1)<1e-7);
const cached=new WeakMap();
export function capture(state,move){
 const axis=moves[move]?.axis;
 if(axis===undefined)return null;
 let set=cached.get(state);if(!set)cached.set(state,set=[]);
 if(set[axis]!==undefined)return set[axis];
 const n=axes[axis].n,chosen=[];
 for(const [i,q] of state.entries()){
  const region=pieces[i].vertices.map(v=>dot(transform(v,q),n)+D);
  const a=region.some(x=>x< -1e-7),b=region.some(x=>x>1e-7);
  if(a&&b)return set[axis]=null;
  if(a)chosen.push(i);
 }
 return set[axis]=chosen.length?chosen:null;
}
export const options=s=>moves.flatMap((_,i)=>capture(s,i)?[i]:[]);
export function turn(state,move){
 const selected=capture(state,move);if(!selected)return null;
 const spin=qangle(moves[move].n,moves[move].angle),next=state.slice();
 for(const i of selected)next[i]=product(spin,state[i]);
 return next;
}
export const shapeKey=s=>pieces.map((p,i)=>p.vertices.map(v=>key(transform(v,s[i]))).sort().join('/')).sort().join('|');
export const stateKey=s=>s.map(key).join(';');

export function singleTurn(part,q,move){
 const n=moves[move].n,spread=pieces[part].vertices.map(v=>dot(transform(v,q),n)+D);
 const inLayer=spread.some(x=>x< -1e-7),outside=spread.some(x=>x>1e-7);
 if(inLayer&&outside)return null;
 return inLayer?product(qangle(n,moves[move].angle),q):q;
}
