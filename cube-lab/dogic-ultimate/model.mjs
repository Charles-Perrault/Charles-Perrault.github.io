import { add,sub,scale,dot,cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';

const eps=1e-8;
export const cut=1/Math.sqrt(5), tipBevel=.96, angle=2*Math.PI/5;
const belt=2/Math.sqrt(5),tau=2*Math.PI/5;
const band=(offset,height)=>Array.from({length:5},(_,i)=>[belt*Math.sin(tau*(i+offset)),belt*Math.cos(tau*(i+offset)),height]);
export const axes=[[0,0,1],...band(0,cut),...band(-.5,-cut),[0,0,-1]];
const palette=['#54a1df','#8a5538','#315acc','#f2d931','#74bd40','#9353b0','#34c9cc','#e34152','#21934d','#343842','#e784c6','#f5f6ef'];
const mean=ps=>scale(ps.reduce(add,[0,0,0]),1/ps.length), key=p=>p.map(v=>Math.round(v*1e7)).join(',');
const unit=p=>scale(p,1/Math.hypot(...p));
const adjacent=(i,j)=>Math.abs(dot(axes[i],axes[j])-cut)<eps;
const shell=[];
for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)if(adjacent(i,j))for(let k=j+1;k<12;k++)if(adjacent(i,k)&&adjacent(j,k)){
 const [a,b,c]=[axes[i],axes[j],axes[k]], outer=cross(sub(b,a),sub(c,a));
 const list=dot(outer,a)>0?[i,j,k]:[i,k,j], normal=unit(mean([a,b,c]));
 shell.push({list,normal});
}
const clip=(poly,n,h,sign)=>poly.flatMap((p,i)=>{
 const q=poly[(i+1)%poly.length],a=sign*(dot(n,p)-h),b=sign*(dot(n,q)-h),out=[];
 if(a>=-eps)out.push(p);
 if((a>eps&&b< -eps)||(a< -eps&&b>eps))out.push(add(p,scale(sub(q,p),a/(a-b))));
 return out;
});
function code(p){
 let low=0,high=0;
 for(const [i,a] of axes.entries()){
   const d=dot(a,p);
   if(d>eps)low|=1<<i;
   if(d>cut+eps)high|=1<<i;
 }
 return low+4096*high;
}
const cutby=(polys,n,h)=>polys.flatMap(p=>{
 const d=p.map(v=>dot(n,v)-h);
 return d.some(v=>v>eps)&&d.some(v=>v< -eps)?[clip(p,n,h,1),clip(p,n,h,-1)]:[p];
});
const painted=shell.flatMap(({list,normal},f)=>{
 const center=mean(list.map(i=>axes[i]));
 return list.flatMap((i,j)=>{
  const v=axes[i], right=axes[list[(j+1)%3]],left=axes[list[(j+2)%3]];
  let polys=[clip([v,mean([v,right]),center,mean([v,left])],v,tipBevel,-1)];
  for(const a of axes){
   polys=cutby(polys,a,0);polys=cutby(polys,a,cut);
  }
  return polys.map(vertices=>{
    const mark=mean(vertices),piece=code(mark);
    return {vertices,normal,mark,piece,color:palette[i],painted:true};
  });
 });
});
const beveled=axes.flatMap(n=>{
 const pts=[...new Map(painted.flatMap(f=>f.vertices.filter(p=>Math.abs(dot(n,p)-tipBevel)<eps)).map(v=>[key(v),v])).values()];
 if(pts.length!==5)throw Error('Dogic Ultimate missing a beveled vertex.');
 const mark=mean(pts), u=unit(sub(pts[0],mark)),v=cross(n,u);
 pts.sort((a,b)=>Math.atan2(dot(a,v),dot(a,u))-Math.atan2(dot(b,v),dot(b,u)));
 let polys=[pts];
 for(const a of axes){
   polys=cutby(polys,a,0);polys=cutby(polys,a,cut);
 }
 return polys.map(vertices=>{
   const mark=mean(vertices);
   return {vertices,normal:n,mark,piece:code(mark),color:'#3e4554',painted:false};
 });
});
export const stickers=painted.concat(beveled);
export const visibleCount=painted.length;
const at=new Map(stickers.map((s,i)=>[key(s.mark),i]));
if(at.size!==stickers.length)throw Error('Overlapping Dogic Ultimate patches.');
const parts=new Map();
for(const [i,s] of stickers.entries()){
 if(!parts.has(s.piece))parts.set(s.piece,[]);
 parts.get(s.piece).push(i);
}
export const pieces=[...parts.values()], partOf=stickers.map(s=>parts.get(s.piece));
export const layers=['outer','inner','wide'];
export const moves=axes.flatMap((_,axis)=>layers.flatMap(layer=>[-1,1].map(direction=>({axis,layer,direction}))));
export const contains=({axis,layer},f)=>{
 const low=Boolean((f.piece%4096)&(1<<axis)), high=Boolean((f.piece>>12)&(1<<axis));
 return layer==='outer'?high:layer==='inner'?low&&!high:layer==='wide'&&low;
};
export const maps=moves.map(m=>stickers.map((s,i)=>contains(m,s)?at.get(key(rotate(s.mark,axes[m.axis],m.direction*angle))):i));
if(maps.some(p=>p.some(i=>i===undefined)||new Set(p).size!==stickers.length))
 throw Error('Dogic Ultimate turn map left the archival lattice.');
export const orbits=(()=>{
 const seen=new Set(),out=[];
 for(const p of pieces)if(!seen.has(p)){
  const q=[p];seen.add(p);out.push(q);
  for(const a of q)for(const m of maps){
   const b=partOf[m[a[0]]];
   if(!seen.has(b)){seen.add(b);q.push(b);}
  }
 }
 return out;
})();
export class DogicUltimate{
 constructor({permutation}={}){
  this.permutation=Array.from(permutation??painted.keys());
  if(this.permutation.length!==visibleCount||new Set(this.permutation).size!==visibleCount||
      this.permutation.some(i=>!Number.isInteger(i)||i<0||i>=visibleCount))throw RangeError('Invalid Dogic Ultimate label permutation.');
  const handed=indices=>{
   const a=indices.map(i=>stickers[i].mark);
   return Math.sign(dot(cross(sub(a[1],a[0]),sub(a[2],a[0])),stickers[indices[0]].normal));
  };
  for(const part of orbits[1]){
   const ids=part.map(i=>this.permutation[i]);
   if(ids.some(i=>partOf[i]!==partOf[ids[0]])||partOf[ids[0]].length!==3||
      partOf[ids[0]].some(i=>!stickers[i].painted))
     throw RangeError('A Dogic Ultimate central piece was split.');
   if(handed(part)!==handed(ids))throw RangeError('A Dogic Ultimate central piece was reflected.');
  }
 }
 get solved(){return this.permutation.every((v,i)=>v===i);}
 get faces(){return stickers.map((f,i)=>({...f,color:i<visibleCount?stickers[this.permutation[i]].color:f.color}));}
 snapshot(){return {permutation:this.permutation.slice()};}
 turn(move){
  if(!Number.isInteger(move?.axis)||!axes[move.axis]||!layers.includes(move.layer)||![-1,1].includes(move.direction))return false;
  const i=6*move.axis+2*layers.indexOf(move.layer)+Number(move.direction>0),p=maps[i],next=[];
  for(let j=0;j<visibleCount;j++)next[p[j]]=this.permutation[j];this.permutation=next;return true;
 }
 scramble(random=Math.random,length=40){
  if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
  const w=[];
  while(w.length<length){const pool=moves.filter(m=>m.axis!==w.at(-1)?.axis);w.push(pool[Math.floor(random()*pool.length)]);}
  return w;
 }
}
