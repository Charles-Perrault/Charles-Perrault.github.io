import { add,sub,scale,dot,cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';

export const cut=Math.tan(Math.PI/5), angle=2*Math.PI/5;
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
const neighboring=(i,j)=>dot(axes[i],axes[j])>.44&&dot(axes[i],axes[j])<.46;
const maskFrom=frame=>frame.reduce((m,i)=>m|(1<<i),0);
const axisKey=new Map(axes.map((n,i)=>[key(n),i]));
function basis(points){
  const det=dot(points[0],cross(points[1],points[2]));
  return {det,inverse:points.map((_,i)=>scale(cross(points[(i+1)%3],points[(i+2)%3]),1/det))};
}
const cornerFrames=[],edgeFrames=[];
for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)if(neighboring(i,j)){
  edgeFrames.push([i,j]);
  for(let k=j+1;k<12;k++)if(neighboring(i,k)&&neighboring(j,k))cornerFrames.push([i,j,k]);
}
const cell=(frame,i)=>{
  const mask=maskFrom(frame), points=frame.map(j=>axes[j]);
  if(points.length===2)points.push(cross(points[0],points[1]));
  return {frame,mask,faces:mesh(mask),...basis(points),i};
};
export const slots=cornerFrames.concat(edgeFrames).map(cell);
const painters=slots.flatMap(s=>s.faces.filter(f=>f.painted));
export const centers=axes.map((normal,i)=>({normal,slot:50+i,mask:1<<i,faces:mesh(1<<i)}));
if(slots.length!==50||slots.some(x=>!x.faces.length)||centers.some(x=>!x.faces.length))
  throw Error('Hexaminx did not generate all 20 corners, 30 edges, and 12 centers.');
export const stickers=slots.flatMap(({frame},slot)=>frame.map(axis=>({slot,axis})));
export const partOf=stickers.map(s=>s.slot);
export const pieces=slots.map((_,i)=>stickers.flatMap((s,k)=>s.slot===i?[k]:[]));
const bySlot=new Map(slots.map(({mask},i)=>[mask,i]));
export const moves=axes.flatMap((_,axis)=>[-1,1].map(direction=>({axis,direction})));
const axisMoves=moves.map(m=>axes.map(v=>axisKey.get(key(rotate(v,axes[m.axis],m.direction*angle)))));
export const maps=moves.map(({axis},turn)=>{
  const p=axisMoves[turn];
  return stickers.map(({slot,axis:n},i)=>{
    if(!(slots[slot].mask&(1<<axis)))return i;
    const newMask=slots[slot].frame.reduce((v,j)=>v|(1<<p[j]),0);
    const dest=bySlot.get(newMask);
    return pieces[dest][slots[dest].frame.indexOf(p[n])];
  });
});
if(maps.some(p=>new Set(p).size!==120||p.some(v=>!Number.isInteger(v)||v<0||v>=120)))
  throw Error('Hexaminx did not close under full turns.');
export const cellMask=slot=>slot<0?0:slot<50?slots[slot].mask:centers[slot-50].mask;
export const contains=({axis},face)=>Boolean(cellMask(face.slot)&(1<<axis));
export class Hexaminx{
  constructor({permutation,twists,variant='regular'}={}){
    if(!['regular','void'].includes(variant))throw RangeError('Unrecognized Hexaminx mode.');
    this.variant=variant;
    this.permutation=Array.from(permutation??stickers.keys());
    if(this.permutation.length!==120||new Set(this.permutation).size!==120||this.permutation.some(i=>!Number.isInteger(i)||i<0||i>=120))
      throw RangeError('Invalid Hexaminx piece-frame permutation.');
    this.twists=variant==='void'?Array(12).fill(0):Array.from(twists??Array(12).fill(0));
    if(this.twists.length!==12||this.twists.some(x=>!Number.isInteger(x)||x<0||x>=5))
      throw RangeError('Invalid Hexaminx center orientations.');
    for(const [slot,{frame}] of slots.entries()){
      const ids=pieces[slot].map(i=>this.permutation[i]), source=partOf[ids[0]];
      if(pieces[source].length!==frame.length||ids.some(i=>partOf[i]!==source))
        throw RangeError('A Hexaminx edge or corner cannot be split.');
      if(frame.length===3){
        const ds=[];
        ids.forEach((id,j)=>ds[pieces[source].indexOf(id)]=axes[frame[j]]);
        if(dot(ds[0],cross(ds[1],ds[2]))*slots[source].det<0)
          throw RangeError('A Hexaminx corner cannot be mirrored.');
      }
    }
  }
  get solved(){return this.permutation.every((v,i)=>v===i)&&this.twists.every(x=>x===0);}
  snapshot(){return {variant:this.variant,permutation:this.permutation.slice(),twists:this.twists.slice()};}
  get faces(){
    const outer=slots.flatMap(({frame},slot)=>{
      const ids=pieces[slot].map(i=>this.permutation[i]), src=partOf[ids[0]], piece=slots[src];
      const targets=[];
      ids.forEach((id,j)=>targets[pieces[src].indexOf(id)]=axes[frame[j]]);
      if(targets.length===2)targets.push(cross(targets[0],targets[1]));
      const rot=v=>targets.reduce((q,u,i)=>add(q,scale(u,dot(v,piece.inverse[i]))),[0,0,0]);
      return piece.faces.map(f=>({...f,slot,mark:rot(f.mark),vertices:f.vertices.map(rot),normal:rot(f.normal)}));
    });
    if(this.variant==='void')return outer;
    const center=centers.flatMap(({normal,slot,faces},i)=>{
      const rot=v=>rotate(v,normal,this.twists[i]*angle);
      return faces.map(f=>({...f,slot,mark:rot(f.mark),vertices:f.vertices.map(rot),normal:rot(f.normal)}));
    });
    return outer.concat(center);
  }
  turn(move){
    if(!Number.isInteger(move?.axis)||!axes[move.axis]||![-1,1].includes(move.direction))return false;
    const p=maps[move.axis*2+Number(move.direction>0)], next=[];
    p.forEach((j,i)=>next[j]=this.permutation[i]);this.permutation=next;
    if(this.variant==='regular')this.twists[move.axis]=(this.twists[move.axis]+move.direction+5)%5;
    return true;
  }
  scramble(random=Math.random,length=36){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const result=[];
    while(result.length<length){
      const u=moves.filter(m=>m.axis!==result.at(-1)?.axis);
      result.push(u[Math.floor(random()*u.length)]);
    }
    return result;
  }
}
