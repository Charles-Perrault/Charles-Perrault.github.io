import {transform,product,qangle} from '../hexashift/model.mjs';
export {transform};
import {describe,split,rotated,average,dot,key,rotate} from '../hexashift/solid.mjs';

const X=[-1,0,0], Z=[0,0,1],D=1/3,eps=1e-7;
const ring=[[1,1,0],[-1,1,0],[-1,-1,0],[1,-1,0]];
const z=(p,h)=>[p[0],p[1],h];
const shell=describe([
  {normal:Z,color:0,points:ring.map(p=>z(p,1))},
  {normal:[0,0,-1],color:1,points:ring.toReversed().map(p=>z(p,-1))},
  ...ring.map((a,i)=>{
    const b=ring[(i+1)%ring.length],n=[(b[1]-a[1])/2,(a[0]-b[0])/2,0];
    return {normal:n,color:i+2,points:[z(a,-1),z(b,-1),z(b,1),z(a,1)]};
  }),
]);
const cut=(cells,n,ds)=>ds.reduce((set,d)=>set.flatMap(b=>split(b,n,d)),cells);
function side(body,n,lo,hi) {
 const pos=body.vertices.map(p=>dot(p,n)),min=Math.min(...pos),max=Math.max(...pos);
 const contains=min>=lo-eps&&max<=hi+eps;
 const crossing=(min<lo-eps&&max>lo+eps)||(min<hi-eps&&max>hi+eps);
 return {contains,crossing};
}
function constructionTurn(s,n,lo,hi,angle){
 let crossing=false;
 const out=s.map(b=>{
  const info=side(b,n,lo,hi);
  crossing||=info.crossing;
  return info.contains?rotated(b,n,angle):b;
 });
 return crossing?null:out;
}
let parts=cut([shell],X,[0]);
parts=constructionTurn(parts,X,-Infinity,0,Math.PI/2);
parts=cut(cut(parts,X,[0]),Z,[-D,D]);
// Sweep the cut relative to the rotating middle layer while the new
// constraints are made, then unwind the five turns without removing cuts.
for(let i=1;i<=5;i++){
 parts=constructionTurn(parts,Z,-D,D,Math.PI/6);
 const a=i*Math.PI/6;
 parts=cut(parts,[-Math.cos(a),-Math.sin(a),0],[0]);
}
for(let i=0;i<5;i++)parts=constructionTurn(parts,Z,-D,D,-Math.PI/6);


export const pieces=parts.map((p,id)=>({...p,id,center:average(p.vertices)}));
const id=Object.freeze([1,0,0,0]), step=Math.PI/6;
export const axes=[{n:Z,angle:step,label:'U',lo:D,hi:Infinity},
  {n:Z,angle:step,label:'D',lo:-Infinity,hi:-D},
  {n:X,angle:Math.PI/2,label:'Slice',lo:-Infinity,hi:0}];
export const home=()=>pieces.map(()=>id);
export const inverse=m=>({...m,steps:-m.steps});
export const solved=state=>state.every(q=>Math.abs(q[0])>1-1e-12);
const cached=new WeakMap();
export function capture(state,{axis}){
  if(!axes[axis])return null;
  let slots=cached.get(state);
  if(!slots)cached.set(state,slots=[]);
  if(slots[axis]!==undefined)return slots[axis];
  const {n,lo,hi}=axes[axis],taken=[];
  for(const [i,q] of state.entries()){
    const pos=pieces[i].vertices.map(p=>dot(transform(p,q),n));
    const min=Math.min(...pos),max=Math.max(...pos);
    if((min<lo-eps&&max>lo+eps)||(min<hi-eps&&max>hi+eps))return slots[axis]=null;
    if(min>=lo-eps&&max<=hi+eps)taken.push(i);
  }
  return slots[axis]=taken.length?taken:null;
}
export function turn(state,move){
  const a=axes[move.axis], limit=move.axis===2?4:12;
  if(!a||!Number.isInteger(move.steps)||!move.steps||Math.abs(move.steps)>=limit)return null;
  const moving=capture(state,move);if(!moving)return null;
  const spin=qangle(a.n,a.angle*move.steps),out=state.slice();
  for(const i of moving)out[i]=product(spin,state[i]);
  return out;
}
export const launch=()=>turn(home(),{axis:2,steps:-1});
const center=pieces.findIndex(body=>body.center[0]>0&&Math.abs(body.center[2])<eps);
export function phase(state){
  const v=transform([0,1,0],state[center]);
  const k=Math.round(-Math.atan2(v[2],v[1])/(Math.PI/2));
  if(Math.abs(v[0])>eps||Math.abs(v[1]-Math.cos(k*Math.PI/2))>eps||Math.abs(v[2]+Math.sin(k*Math.PI/2))>eps)
    throw Error('Invalid moving middle orientation.');
  return (k+4)%4;
}
export function options(state,all=false){
  return axes.flatMap(({label},axis)=>capture(state,{axis})?
    (all?(axis===2?[1,-1,2]:[1,-1,2,-2,3,-3,4,-4,5,-5,6]):[1,-1]).map(steps=>({axis,steps})):[]);
}
function position([x,y,z]){
  if(Math.abs(z)<D-eps)return -1;
  const polar=((Math.atan2(y,x)+Math.PI/2+2*Math.PI)%(2*Math.PI))/step;
  return Math.floor(polar)+(z<0?12:0);
}
const homeSlot=pieces.map(p=>position(p.center));
export function asSquare2(state){
  const k=phase(state);
  if(k%2)return null;
  const slots=Array(24).fill(-1);
  for(const [i,q] of state.entries()){
    if(homeSlot[i]<0)continue;
    const j=position(transform(pieces[i].center,q));
    if (j<0||slots[j]!==-1)throw Error('Overlapping Square-2 Shift wedge positions.');
    slots[j]=homeSlot[i];
  }
  if(slots.includes(-1))throw Error('Missing Square-2 Shift wedge.');
  return {top:slots.slice(0,12),bottom:slots.slice(12),flipped:k===2};
}
export function certify(){
  const opened=home(), parked=turn(opened,{axis:2,steps:1});
  if(!capture(opened,{axis:0})||!capture(opened,{axis:1})||!capture(opened,{axis:2})||
    capture(parked,{axis:0})||capture(parked,{axis:1})||!capture(parked,{axis:2}))
    throw Error('Square-2 Shift lock geometry has changed.');
  const s=pieces[center].vertices.map(v=>transform(v,parked[center])[2]);
  if(Math.min(...s)>=-D||Math.max(...s)<=D)throw Error('Middle-piece lock witness failed.');
  return true;
}
