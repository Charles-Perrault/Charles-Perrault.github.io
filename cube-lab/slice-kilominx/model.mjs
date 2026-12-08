import solids from '../more-puzzles/solids.mjs';
import { add, sub, scale, dot } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';

const raw=solids.dodecahedron, radius=Math.hypot(...raw[0][2][0]), eps=1e-8;
const key=p=>String(p.map(v=>Math.round(v*1e8)));
const mean=p=>scale(p.reduce(add,[0,0,0]),1/p.length);
export const shell=raw.map(([normal,,vertices])=>({normal,vertices:vertices.map(v=>scale(v,1/radius))}));
export const vertices=[...new Map(shell.flatMap(f=>f.vertices).map(v=>[key(v),v])).values()];
export const sliceAxes=shell.map(f=>f.normal).filter((v,i,a)=>!a.slice(0,i).some(w=>Math.abs(dot(v,w))>1-eps));
const axial=shell[0].vertices[0], high=dot(axial,shell[0].normal);
const low=Math.max(...vertices.map(v=>dot(v,shell[0].normal)).filter(v=>v<high-eps));
export const cut=(low+high)/2, angle=2*Math.PI/5;
const polygonClip=(p,axis,h,sign)=>p.flatMap((v,i)=>{
  const w=p[(i+1)%p.length], a=sign*(dot(v,axis)-h),b=sign*(dot(w,axis)-h),out=[];
  if(a>=-eps)out.push(v);
  if((a>eps&&b< -eps)||(a< -eps&&b>eps))out.push(add(v,scale(sub(w,v),a/(a-b))));
  return out;
});
export const surfaces=shell.flatMap(({normal,vertices:corners},face)=>{
  let polys=[corners];
  for(const axis of sliceAxes)for(const h of [-cut,cut])polys=polys.flatMap(p=>{
    const d=p.map(v=>dot(v,axis)-h);
    return d.some(v=>v< -eps)&&d.some(v=>v>eps)?
      [polygonClip(p,axis,h,1),polygonClip(p,axis,h,-1)]:[p];
  });
  return polys.map(poly=>{
    const corner=vertices.findIndex(c=>poly.some(p=>key(c)===key(p)));
    return {vertices:poly,normal,face,mark:mean(poly),corner};
  });
});
export const stickers=surfaces.filter(f=>f.corner>=0);
export const pieces=vertices.map((_,i)=>stickers.flatMap((f,j)=>f.corner===i?[j]:[]));
if(stickers.length!==60||pieces.some(p=>p.length!==3))throw Error('Expected twenty Slice Kilominx corners.');
const at=new Map(stickers.map((s,i)=>[key(s.normal)+':'+key(vertices[s.corner]),i]));
const index=new Map(stickers.map((s,i)=>[s,i]));
export const contains=({axis},s)=>Math.abs(dot(s.mark,sliceAxes[axis]))<cut+eps;
export const moves=sliceAxes.flatMap((_,axis)=>[-1,1].map(direction=>({axis,direction})));
export const maps=moves.map(m=>stickers.map((s,i)=>{
  if(!contains(m,s))return i;
  const rot=p=>rotate(p,sliceAxes[m.axis],m.direction*angle);
  return at.get(key(rot(s.normal))+':'+key(rot(vertices[s.corner])));
}));
if(maps.some(p=>p.some(i=>i===undefined)||new Set(p).size!==60))throw Error('A Slice Kilominx slice left the orbit.');
const palette=['#f2f2eb','#e5d42b','#f04b47','#ac44ad','#f78330','#417bc9','#16a863','#f16ba4','#61cad7','#89b841','#fee4a4','#838699'];
export class SliceKilominx{
  constructor({permutation}={}){
    this.permutation=Array.from(permutation??stickers.keys());
    if(this.permutation.length!==60||new Set(this.permutation).size!==60||
      this.permutation.some(i=>!Number.isInteger(i)||i<0||i>=60))throw RangeError('Invalid Slice Kilominx sticker permutation.');
  }
  get solved(){return this.permutation.every((v,i)=>v===i);}
  get faces(){return surfaces.map(s=>({...s,color:s.corner<0?'#545968':palette[stickers[this.permutation[index.get(s)]].face]}));}
  snapshot(){return {permutation:this.permutation.slice()};}
  turn(move){
    if((move?.layer!==undefined&&move.layer!=='slice')||!Number.isInteger(move?.axis)||!sliceAxes[move.axis]||![-1,1].includes(move.direction))return false;
    const p=maps[2*move.axis+Number(move.direction>0)], next=[];
    p.forEach((j,i)=>next[j]=this.permutation[i]);
    this.permutation=next;
    return true;
  }
  scramble(random=Math.random,length=32){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const word=[];
    while(word.length<length){
      const available=moves.filter(m=>m.axis!==word.at(-1)?.axis);
      word.push(available[Math.floor(random()*available.length)]);
    }
    return word;
  }
}
