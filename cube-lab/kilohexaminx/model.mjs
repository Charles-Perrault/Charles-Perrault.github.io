import { add,sub,scale,dot,cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';

export const cut=.63, angle=2*Math.PI/5;
const eps=1e-8,p=Math.atan(2)/2,s=Math.sin(p),c=Math.cos(p);
const primary=[[0,s,c],[0,-s,c],[s,c,0],[-s,c,0],[c,0,s],[c,0,-s]];
export const axes=primary.flatMap(a=>[a,scale(a,-1)]);
const cubeAxes=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
const palette=['#e53d45','#ef8b38','#376bc5','#2da956','#f9df28','#f6f6ef'];
const facePlanes=cubeAxes.map(n=>[n,1]), cutPlanes=axes.map(n=>[n,cut]), planes=facePlanes.concat(cutPlanes);
const key=p=>p.map(v=>Math.round(1e8*v)).join(',');
const average=pts=>scale(pts.reduce(add,[0,0,0]),1/pts.length);
const unit=a=>scale(a,1/Math.hypot(...a));
const masks=p=>axes.reduce((x,a,i)=>dot(a,p)>cut?x|(1<<i):x,0);

const vertices=[], found=new Set();
for(let i=0;i<planes.length;i++)for(let j=i+1;j<planes.length;j++)for(let k=j+1;k<planes.length;k++){
  const [[a,x],[b,y],[c,z]]=[planes[i],planes[j],planes[k]], u=cross(b,c),v=cross(c,a),w=cross(a,b),den=dot(a,u);
  if(Math.abs(den)<eps)continue;
  const q=scale(add(add(scale(u,x),scale(v,y)),scale(w,z)),1/den), tag=key(q);
  if(q.some(v=>Math.abs(v)>1+eps)||found.has(tag))continue;
  found.add(tag);vertices.push(q);
}
const mesh=mask=>{
  const ps=vertices.filter(p=>axes.every((n,i)=>(mask&(1<<i))?dot(n,p)>=cut-eps:dot(n,p)<=cut+eps));
  return planes.flatMap(([normal,h],i)=>{
    const vs=ps.filter(v=>Math.abs(dot(normal,v)-h)<eps);
    if(vs.length<3)return [];
    const center=average(vs),d=sub(vs[0],center);
    if(Math.hypot(...d)<eps)return [];
    const outward=i>=6&&(mask&(1<<(i-6)))?scale(normal,-1):normal;
    const x=unit(d),y=cross(outward,x);
    vs.sort((a,b)=>Math.atan2(dot(sub(a,center),y),dot(sub(a,center),x))-Math.atan2(dot(sub(b,center),y),dot(sub(b,center),x)));
    const area=vs.reduce((sum,p,i)=>sum+dot(outward,cross(sub(p,center),sub(vs[(i+1)%vs.length],center))),0);
    if(area<eps)return [];
    return [{vertices:vs,normal:outward,mark:center,color:i<6?palette[i]:'#1e2531',painted:i<6}];
  });
};
export const core=mesh(0).map(f=>({...f,vertices:f.vertices.map(p=>scale(p,.998)),slot:-1,color:'#303745'}));
const corners=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x,y,z])));
const edges=[-1,1].flatMap(a=>[-1,1].flatMap(b=>[[a,b,0],[a,0,b],[0,a,b]]));
const probes=corners.concat(edges);
const cornerMasks=probes.map(masks);
export const slots=cornerMasks.map((mask,i)=>{
  const frame=axes.flatMap((_,j)=>mask&(1<<j)?[j]:[]);
  if(frame.length!==3)throw Error('A Kilohexaminx corner did not have three axes.');
  const ns=frame.map(j=>axes[j]), det=dot(ns[0],cross(ns[1],ns[2]));
  const inverse=ns.map((_,i)=>scale(cross(ns[(i+1)%3],ns[(i+2)%3]),1/det));
  const faces=mesh(mask);
  if(faces.filter(f=>f.painted).length!==(i<8?3:2))throw Error('Unexpected archived Kilohexaminx corner mesh.');
  return {mask,frame,inverse,faces,anchor:probes[i],det};
});
export const stickers=slots.flatMap(({frame},slot)=>frame.map(axis=>({slot,axis})));
const bySlot=new Map(slots.map(({mask},i)=>[mask,i]));
const axisKey=new Map(axes.map((n,i)=>[key(n),i]));
const axisMoves=axes.flatMap((n,a)=>[-1,1].map(d=>axes.map(v=>axisKey.get(key(rotate(v,n,d*angle))))));
export const moves=axes.flatMap((_,axis)=>[-1,1].map(direction=>({axis,direction})));
export const maps=moves.map(({axis},turn)=>{
  const p=axisMoves[turn];
  return stickers.map(({slot,axis:n},i)=>{
    if(!(slots[slot].mask&(1<<axis)))return i;
    const newMask=slots[slot].frame.reduce((v,j)=>v|(1<<p[j]),0);
    const dest=bySlot.get(newMask);
    return dest*3+slots[dest].frame.indexOf(p[n]);
  });
});
if(maps.some(p=>new Set(p).size!==60||p.some(v=>!Number.isInteger(v)||v<0||v>=60)))
  throw Error('Kilohexaminx did not close under full turns.');
export const contains=({axis},face)=>face.slot>=0&&Boolean(slots[face.slot].mask&(1<<axis));
export class Kilohexaminx{
  constructor({permutation}={}){
    this.permutation=Array.from(permutation??stickers.keys());
    if(this.permutation.length!==60||new Set(this.permutation).size!==60||this.permutation.some(i=>!Number.isInteger(i)||i<0||i>=60))
      throw RangeError('Invalid Kilohexaminx piece-frame permutation.');
    for(const [slot,{frame}] of slots.entries()){
      const ids=this.permutation.slice(slot*3,slot*3+3), source=ids[0]/3|0;
      if(ids.some(i=>(i/3|0)!==source))throw RangeError('A Kilohexaminx corner cannot be split.');
      const directions=[];
      ids.forEach((id,j)=>directions[id%3]=axes[frame[j]]);
      if(dot(directions[0],cross(directions[1],directions[2]))*slots[source].det<0)
        throw RangeError('A Kilohexaminx corner cannot be mirrored.');
    }
  }
  get solved(){return this.permutation.every((v,i)=>v===i);}
  snapshot(){return {permutation:this.permutation.slice()};}
  get faces(){
    return core.concat(slots.flatMap(({frame},slot)=>{
      const source=this.permutation.slice(slot*3,slot*3+3);
      const from=source[0]/3|0, piece=slots[from];
      if(source.some(i=>(i/3|0)!==from))throw Error('A Kilohexaminx rigid piece was split.');
      const toNorms=[];
      source.forEach((v,j)=>toNorms[v%3]=axes[frame[j]]);
      const rot=v=>toNorms.reduce((q,u,i)=>add(q,scale(u,dot(v,piece.inverse[i]))),[0,0,0]);
      return piece.faces.map(f=>({...f,slot,mark:rot(f.mark),vertices:f.vertices.map(rot),normal:rot(f.normal)}));
    }));
  }
  turn(move){
    if(!Number.isInteger(move?.axis)||!axes[move.axis]||![-1,1].includes(move.direction))return false;
    const p=maps[move.axis*2+Number(move.direction>0)], next=[];
    p.forEach((j,i)=>next[j]=this.permutation[i]);this.permutation=next;return true;
  }
  scramble(random=Math.random,length=34){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const result=[];
    while(result.length<length){
      const u=moves.filter(m=>m.axis!==result.at(-1)?.axis);
      result.push(u[Math.floor(random()*u.length)]);
    }
    return result;
  }
}
