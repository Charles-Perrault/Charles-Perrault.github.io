import { add,sub,scale,dot,cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';

const eps=1e-8,p=Math.atan(2)/2,s=Math.sin(p),c=Math.cos(p);
export const axes=[[0,s,c],[0,-s,c],[s,c,0],[-s,c,0],[c,0,s],[c,0,-s]].flatMap(v=>[v,scale(v,-1)]);
export const cuts=[1/(s+c),1/(s+c)+.082], angle=2*Math.PI/5;
const unit=a=>scale(a,1/Math.hypot(...a)), key=p=>p.map(v=>Math.round(v*1e7)).join(',');
const axisKey=new Map(axes.map((n,i)=>[key(n),i]));
const cubeAxes=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
const palette=['#e53d45','#ef8b38','#376bc5','#2da956','#f9df28','#f6f6ef'];
const facePlanes=cubeAxes.map(n=>[n,1]), planes=facePlanes.concat(cuts.flatMap(h=>axes.map(n=>[n,h])));
const base=4096;
function tag(low,high){return low+base*high;}
function levels(p){
 let low=0,high=0;
 for(const [i,n] of axes.entries()){const d=dot(n,p);if(d>cuts[0])low|=1<<i;if(d>cuts[1])high|=1<<i;}
 return tag(low,high);
}
function clip(poly,n,h,sgn){
 return poly.flatMap((p,i)=>{
  const q=poly[(i+1)%poly.length], a=sgn*(dot(p,n)-h),b=sgn*(dot(q,n)-h), out=[];
  if(a>=-eps)out.push(p);
  if((a>eps&&b< -eps)||(a< -eps&&b>eps))out.push(add(p,scale(sub(q,p),a/(a-b))));
  return out;
 });
}
const avg=pts=>scale(pts.reduce(add,[0,0,0]),1/pts.length);
const paintedMasks=new Set();
for(const [j,n] of cubeAxes.entries()){
 const a=unit(cross(n,j<2?[0,0,1]:[1,0,0])),b=cross(n,a);
 let p=[[sub(sub(n,a),b),add(sub(n,b),a),add(add(n,a),b),add(sub(n,a),b)]];
 for(const [a,h] of planes.slice(6))p=p.flatMap(poly=>{
  const d=poly.map(v=>dot(v,a)-h);
  return d.some(v=>v>eps)&&d.some(v=>v< -eps)?[clip(poly,a,h,1),clip(poly,a,h,-1)]:[poly];
 });
 p.forEach(poly=>paintedMasks.add(levels(avg(poly))));
}
const vertices=[],found=new Set();
for(let i=0;i<planes.length;i++)for(let j=i+1;j<planes.length;j++)for(let k=j+1;k<planes.length;k++){
 const [[a,x],[b,y],[c,z]]=[planes[i],planes[j],planes[k]],u=cross(b,c),v=cross(c,a),w=cross(a,b),den=dot(a,u);
 if(Math.abs(den)<eps)continue;
 const q=scale(add(add(scale(u,x),scale(v,y)),scale(w,z)),1/den), id=key(q);
 if(q.some(x=>Math.abs(x)>1+eps)||found.has(id))continue;
 found.add(id);vertices.push(q);
}
function mesh(code){
 if(!paintedMasks.has(code))return [];
 const low=code%base,high=code>>12;
 const pts=vertices.filter(p=>axes.every((n,i)=>{
   const d=dot(n,p),a=Boolean(low&(1<<i)),b=Boolean(high&(1<<i));
   return (a?d>=cuts[0]-eps:d<=cuts[0]+eps)&&(b?d>=cuts[1]-eps:d<=cuts[1]+eps);
 }));
 return planes.flatMap(([n,h],i)=>{
   const vs=pts.filter(v=>Math.abs(dot(n,v)-h)<eps);
   if(vs.length<3)return [];
   const mark=avg(vs), v=sub(vs[0],mark);
   if(Math.hypot(...v)<eps)return [];
   const isHigh=i>=18, bit=1<<((i-6)%12);
   const normal=i>=6&&((isHigh?high:low)&bit)?scale(n,-1):n, a=unit(v),b=cross(normal,a);
   vs.sort((p,q)=>Math.atan2(dot(sub(p,mark),b),dot(sub(p,mark),a))-Math.atan2(dot(sub(q,mark),b),dot(sub(q,mark),a)));
   if(vs.reduce((n,v,i)=>n+dot(normal,cross(sub(v,mark),sub(vs[(i+1)%vs.length],mark))),0)<eps)return [];
   return [{vertices:vs,normal,mark,painted:i<6,color:i<6?palette[i]:'#1e2531'}];
 });
}
export const layers=['outer','inner','wide'];
export const moves=axes.flatMap((_,axis)=>layers.flatMap(layer=>[-1,1].map(direction=>({axis,layer,direction}))));
export const axisMoves=moves.map(({axis,direction})=>axes.map(v=>axisKey.get(key(rotate(v,axes[axis],direction*angle)))));
const selected=({axis,layer},code)=>{
 const a=1<<axis, low=code%base, high=code>>12;
 return layer==='outer'?Boolean(high&a):layer==='inner'?Boolean(low&a)&&!(high&a):layer==='wide'&&Boolean(low&a);
};
const nextCode=(code,id)=>{
 if(!selected(moves[id],code))return code;
 const p=axisMoves[id];let low=0,high=0;
 for(let i=0;i<12;i++){
  if((code%base)&(1<<i))low|=1<<p[i];
  if((code>>12)&(1<<i))high|=1<<p[i];
 }
 return tag(low,high);
};
const known=new Set(paintedMasks), codes=[...known];
for(const code of codes)for(const id of moves.keys()){
 const k=nextCode(code,id);
 if(!known.has(k)){known.add(k);codes.push(k);}
}
function basis(points){
 const det=dot(points[0],cross(points[1],points[2]));
 return {det,inverse:points.map((_,i)=>scale(cross(points[(i+1)%3],points[(i+2)%3]),1/det))};
}
export const core=mesh(0).map(f=>({...f,slot:-1,color:'#303745'}));
export const centers=[],slots=[];
for(const code of codes.sort((a,b)=>a-b)){
 if(!code)continue;
 const frame=axes.flatMap((_,i)=>(code%base)&(1<<i)?[i]:[]), faces=mesh(code);
 if(frame.length===1)centers.push({code,axis:frame[0],faces});
 else {
  const points=frame.map(i=>axes[i]);
  if(points.length===2)points.push(cross(points[0],points[1]));
  slots.push({code,frame,faces,...basis(points)});
 }
}
const bySlot=new Map(slots.map(({code},i)=>[code,i]));
export const stickers=slots.flatMap(({frame},slot)=>frame.map(axis=>({axis,slot})));
export const partOf=stickers.map(s=>s.slot);
export const pieces=slots.map((_,i)=>stickers.flatMap((s,j)=>s.slot===i?[j]:[]));
export const maps=moves.map((m,id)=>stickers.map(({axis,slot},i)=>{
  const code=slots[slot].code;
  if(!selected(m,code))return i;
  const dest=bySlot.get(nextCode(code,id)), n=axisMoves[id][axis];
  return pieces[dest][slots[dest].frame.indexOf(n)];
}));
if(maps.some(p=>new Set(p).size!==stickers.length||p.some(i=>!Number.isInteger(i))))throw Error('Hexaminx Master move did not close.');
export const orbits=(()=>{
 const found=new Set(),out=[];
 for(let i=0;i<slots.length;i++)if(!found.has(i)){
  const q=[i];out.push(q);found.add(i);
  for(const j of q)for(const p of maps){
   const n=partOf[p[pieces[j][0]]];
   if(!found.has(n)){found.add(n);q.push(n);}
  }
 }
 return out;
})();
export const codeOfSlot=i=>i<0?0:i<slots.length?slots[i].code:centers[i-slots.length].code;
export const contains=(m,f)=>selected(m,codeOfSlot(f.slot));
export class HexaminxMaster{
 constructor({permutation,twists}={}){
  this.permutation=Array.from(permutation??stickers.keys());
  if(this.permutation.length!==stickers.length||new Set(this.permutation).size!==stickers.length||this.permutation.some(i=>!Number.isInteger(i)||i<0||i>=stickers.length))
    throw RangeError('Invalid Hexaminx Master frame permutation.');
  this.twists=Array.from(twists??Array(centers.length).fill(0));
  if(this.twists.length!==centers.length||this.twists.some(i=>!Number.isInteger(i)||i<0||i>=5))throw RangeError('Invalid Hexaminx Master center orientations.');
  for(const [j,p] of pieces.entries()){
   const ids=p.map(i=>this.permutation[i]),src=partOf[ids[0]];
   if(pieces[src].length!==p.length||ids.some(i=>partOf[i]!==src))throw RangeError('A Hexaminx Master piece was split.');
   if(p.length===3){
    const a=[];ids.forEach((id,k)=>a[pieces[src].indexOf(id)]=axes[slots[j].frame[k]]);
    if(dot(a[0],cross(a[1],a[2]))*slots[src].det<0)throw RangeError('A Hexaminx Master corner was mirrored.');
   }
  }
 }
 get solved(){return this.permutation.every((v,i)=>v===i)&&this.twists.every(i=>!i);}
 snapshot(){return {permutation:this.permutation.slice(),twists:this.twists.slice()};}
 get faces(){
  if(this.faceCache)return this.faceCache;
  return this.faceCache=core.concat(slots.flatMap(({frame},slot)=>{
   const ids=pieces[slot].map(i=>this.permutation[i]), source=partOf[ids[0]], p=slots[source], n=[];
   ids.forEach((i,j)=>n[pieces[source].indexOf(i)]=axes[frame[j]]);
   if(n.length===2)n.push(cross(n[0],n[1]));
   const rot=v=>n.reduce((q,u,i)=>add(q,scale(u,dot(v,p.inverse[i]))),[0,0,0]);
   return p.faces.map(f=>({...f,slot,mark:rot(f.mark),vertices:f.vertices.map(rot),normal:rot(f.normal)}));
  }),centers.flatMap(({axis,faces},i)=>{
   const rot=v=>rotate(v,axes[axis],angle*this.twists[i]),slot=slots.length+i;
   return faces.map(f=>({...f,slot,mark:rot(f.mark),vertices:f.vertices.map(rot),normal:rot(f.normal)}));
  }));
 }
 turn(move){
  if(!Number.isInteger(move?.axis)||!axes[move.axis]||!layers.includes(move.layer)||![-1,1].includes(move.direction))return false;
  const id=6*move.axis+2*layers.indexOf(move.layer)+Number(move.direction>0), next=[];
  maps[id].forEach((j,i)=>next[j]=this.permutation[i]);this.permutation=next;this.faceCache=null;
  centers.forEach((c,j)=>{if(selected(move,c.code))this.twists[j]=(this.twists[j]+move.direction+5)%5;});
  return true;
 }
 scramble(random=Math.random,length=38){
  if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
  const words=[];
  while(words.length<length){
   const pool=moves.filter(m=>m.axis!==words.at(-1)?.axis);
   words.push(pool[Math.floor(random()*pool.length)]);
  }
  return words;
 }
}
