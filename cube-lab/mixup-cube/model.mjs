// Oskar van Deventer's classic Mixup Cube. Outer turns are 90°, middle
// slices 45°. The slot system is exact apart from floating-point display
// vectors; all permutation/orientation tables use small integer IDs.
const axes=[0,1,2],signs=[-1,1];
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const scale=(p,s)=>p.map(x=>x*s);
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const cross=([x,y,z],[l,m,n])=>[y*n-z*m,z*l-x*n,x*m-y*l];
export const unit=p=>scale(p,1/Math.hypot(...p));
const vector=(i,s=1)=>axes.map(j=>i===j?s:0);
const near=(p,q)=>p.every((x,i)=>Math.abs(x-q[i])<1e-8);
const keys=['L','R','D','U','B','F'];
const inks=['#ff8b38','#e74b50','#f6d64d','#f8f6ee','#477ed5','#37ab70'];
export const slab=Math.SQRT2-1;
export const normals=axes.flatMap(i=>signs.map(s=>vector(i,s)));
const corners=signs.flatMap(x=>signs.flatMap(y=>signs.map(z=>[x,y,z])));
const edges=axes.flatMap(zero=>signs.flatMap(a=>signs.map(b=>axes.map(i=>i===zero?0:i===(zero+1)%3?a:b))));
export const slots=[...corners,...normals,...edges];
export const basis=slots.map((p,id)=>{
  const n=unit(p), first=id<8?vector(0,p[0]):vector(p.findIndex(x=>x===0));
  const u=unit(add(first,scale(n,-dot(first,n))));
  const v=cross(n,u);
  return {n,u,v,count:id<8?3:4};
});
const frameTurns=basis.map(({u,v,count})=>Array.from({length:count},(_,o)=>{
  const r=2*Math.PI*o/count;return add(scale(u,Math.cos(r)),scale(v,Math.sin(r)));
}));
export function rotateMixupVector(p,axis,angle){
  const [i,j]=[(axis+1)%3,(axis+2)%3];
  const out=p.slice(), c=Math.cos(angle),s=Math.sin(angle);
  out[i]=c*p[i]-s*p[j];out[j]=s*p[i]+c*p[j];
  return out;
}
export const mixupMoves=axes.flatMap(axis=>[-1,0,1].flatMap(layer=>signs.map(direction=>
  Object.freeze({axis,layer,direction}))));
export const selected=(slot,{axis,layer})=>slots[slot][axis]===layer;
export const moveId=({axis,layer,direction})=>axis*6+(layer+1)*2+Number(direction===1);
export const moveAngle=({layer,direction})=>direction*Math.PI/(layer===0?4:2);
export function moveLabel({axis,layer,direction}){
  const face=layer===0?['M','E','S'][axis]:keys[axis*2+Number(layer===1)];
  const reverse=direction===(layer||[-1,-1,1][axis]);
  return face+(layer===0?'½':'')+(reverse?'′':'');
}
export const mixupDestinations=mixupMoves.map(move=>slots.map((p,i)=>{
  if(!selected(i,move))return i;
  const target=rotateMixupVector(basis[i].n,move.axis,moveAngle(move));
  const j=basis.findIndex(({n})=>near(n,target));
  if(j<0)throw Error('Mixup move misses the discrete slot system.');
  return j;
}));
export const mixupTwists=mixupMoves.map((move,m)=>slots.map((p,i)=>{
  if(!selected(i,move))return 0;
  const j=mixupDestinations[m][i],t=rotateMixupVector(basis[i].u,move.axis,moveAngle(move));
  const o=frameTurns[j].findIndex(u=>near(u,t));
  if(o<0)throw Error('Mixup move misses the discrete orientation system.');
  return o;
}));
export const identity=slots.map((_,i)=>i);
export const solvedTurns=slots.map(()=>0);
export class MixupCube{
  constructor({permutation=identity,twists=solvedTurns}={}){
    if(permutation.length!==26||new Set(permutation).size!==26||
       permutation.some((j,i)=>!Number.isInteger(j)||j<0||j>=26||(i<8)!==(j<8))||
       twists.length!==26||twists.some((j,i)=>!Number.isInteger(j)||j<0||j>=basis[i].count))throw RangeError('Invalid Mixup Cube state.');
    this.permutation=Array.from(permutation);this.twists=Array.from(twists);
  }
  snapshot(){return {permutation:this.permutation.slice(),twists:this.twists.slice()};}
  get solved(){return this.permutation.every((j,i)=>j===i&&(i>=8&&i<14||this.twists[i]===0));}
  turn(move){
    if(!axes.includes(move?.axis)||![-1,0,1].includes(move.layer)||!signs.includes(move.direction))return false;
    const id=moveId(move), pp=[],tt=[];
    for(const [i,j] of mixupDestinations[id].entries()){
      pp[j]=this.permutation[i];tt[j]=(this.twists[i]+mixupTwists[id][i])%basis[i].count;
    }
    this.permutation=pp;this.twists=tt;return true;
  }
  scramble(rng=Math.random,length=35){
    const out=[];
    for(let i=0;i<length;i++){
      const candidates=mixupMoves.filter(m=>out.at(-1)?.axis!==m.axis);
      out.push(candidates[Math.floor(rng()*candidates.length)]);
    }
    return out;
  }
  get faces(){
    return this.permutation.flatMap((home,slot)=>pieces[home].map(({face,vertices,anchor,normal})=>{
      const transform=p=>poseVector(p,home,slot,this.twists[slot]);
      return {slot,face,color:inks[face],vertices:vertices.map(transform),anchor:transform(anchor),normal:transform(normal)};
    }));
  }
}
export function poseVector(p,home,slot,orientation){
  const h=basis[home],{n}=basis[slot],u=frameTurns[slot][orientation],v=cross(n,u);
  return add(add(scale(n,dot(p,h.n)),scale(u,dot(p,h.u))),scale(v,dot(p,h.v)));
}
export const pieces=slots.map(position=>normals.flatMap((normal,face)=>{
  if(dot(position,normal)!==1)return [];
  const n=face>>1, u=(n+1)%3,v=(n+2)%3;
  const bounds=i=>position[i]===0?[-slab,slab]:position[i]===1?[slab,1]:[-1,-slab];
  const [a,b]=bounds(u),[c,d]=bounds(v);
  const at=(x,y)=>normal.map((z,i)=>i===u?x:i===v?y:z);
  const vertices=[at(a,c),at(b,c),at(b,d),at(a,d)];
  if(face%2===0)vertices.reverse();
  return [{normal,face,vertices,anchor:at((a+b)/2,(c+d)/2)}];
}));
