import {average,describe,dot,eps,split,unit} from '../hexashift/solid.mjs';
const N=10,S=Math.PI/5,H=.2,Z=[0,0,1], mod=i=>((i%N)+N)%N;
const ring=Array.from({length:5},(_,i)=>[Math.cos(2*i*S),Math.sin(2*i*S),0]);
const at=(p,h)=>[p[0],p[1],h];
const shell=describe([
  {points:ring.map(p=>at(p,H)),color:6,normal:Z},
  {points:ring.toReversed().map(p=>at(p,-H)),color:5,normal:[0,0,-1]},
  ...ring.map((a,i)=>{
    const b=ring[(i+1)%5],n=unit([b[1]-a[1],a[0]-b[0],0]);
    return {normal:n,color:i,points:[at(a,-H),at(b,-H),at(b,H),at(a,H)]};
  }),
]);
const slotOf=([x,y])=>mod(Math.floor((Math.atan2(y,x)+2*Math.PI-S/2)/S));
const solids=ring.reduce((parts,n)=>parts.flatMap(body=>split(body,n,0)),[shell]);
export const pieces=solids.map(body=>({...body,center:average(body.vertices)}))
  .sort((a,b)=>slotOf(a.center)-slotOf(b.center)).map((b,id)=>({...b,id}));
if(pieces.length!==N||pieces.some((p,i)=>slotOf(p.center)!==i))throw Error('Floppy Crystal cuts did not form ten slots.');
export const moves=ring.flatMap((n,axis)=>[1,-1].map(side=>({n:n.map(x=>x*side),axis,side,angle:Math.PI,
  kind:'side',label:'ABCDE'[axis]+(side===1?'+':'−')+'2',inverse:2*axis+Number(side<0)})));
const rotations=Array.from({length:N},(_,k)=>[Math.cos(k*S),Math.sin(k*S)]);
export function poseVector([x,y,z],slot,part){
  const flip=slot&1,t=slot>>1;
  const [c,s]=rotations[mod(flip?t+part+2:t-part)];
  return flip?[c*x+s*y,s*x-c*y,-z]:[c*x-s*y,s*x+c*y,z];
}
const polyKeys=pieces.map(body=>body.vertices.map(p=>p.map(x=>Math.round(x*1e7)).join(',')).sort().join(';'));
function polyMatch(body,slot,part){
 return body.vertices.map(p=>poseVector(p,slot,part).map(x=>Math.round(x*1e7)).join(',')).sort().join(';')===polyKeys[slot>>1];
}
for(const part of pieces.keys())for(const s of pieces.keys()){
 // The vertex-centered and face-centered wedges are alternating shapes.
 // A matching signed rigid frame can occupy only its own family of slots.
 if((part&1)===(s&1)&&(!polyMatch(pieces[part],s<<1,part)||!polyMatch(pieces[part],(s<<1)|1,part)))throw Error('Unexpected Floppy Crystal signed-slot geometry.');
}
const actionMap=moves.map(m=>Uint8Array.from({length:2*N},(_,slot)=>{
  const p=pieces[slot>>1], distances=p.vertices.map(v=>dot(v,m.n));
  const inLayer=distances.some(x=>x>eps),out=distances.some(x=>x<-eps);
  if(inLayer&&out)throw Error('A Floppy Crystal cap would cut an existing piece.');
  if(!inLayer)return slot;
  return (mod(m.axis*4-(slot>>1)-2)<<1)|((slot&1)^1);
}));
for(const map of actionMap)if(new Set(map).size!==2*N||map.some((s,i)=>map[s]!==i))throw Error('Invalid half-turn map.');
export {actionMap};
export const home=()=>pieces.map((_,i)=>2*i);
export const solved=state=>state.every((s,i)=>s===2*i);
export const valid=state=>Array.isArray(state)&&state.length===N&&state.every((s,i)=>
  Number.isInteger(s)&&s>=0&&s<2*N&&polyMatch(pieces[i],s,i))&&new Set(state.map(s=>s>>1)).size===N;
export const canTurn=(s,m)=>Boolean(actionMap[m]);
export const moving=(state,m)=>actionMap[m]?state.map(s=>Number(s!==actionMap[m][s])):null;
export const turn=(state,m)=>actionMap[m]?state.map(s=>actionMap[m][s]):null;
export const legal=()=>moves.map((_,i)=>i);
