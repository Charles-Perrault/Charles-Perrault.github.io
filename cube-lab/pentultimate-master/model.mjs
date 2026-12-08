import solids from '../more-puzzles/solids.mjs';
import { add,sub,scale,dot,cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';
const raw=solids.dodecahedron, radius=Math.hypot(...raw[0][2][0]);
const key=p=>p.map(v=>Math.round(1e8*v)).join(','),eps=1e-8;
const mean=p=>scale(p.reduce(add,[0,0,0]),1/p.length);
export const shell=raw.map(([normal,,vertices])=>({normal,vertices:vertices.map(v=>scale(v,1/radius))}));
const opp=i=>shell.findIndex(f=>dot(f.normal,shell[i].normal)<-1+eps);
const mid=shell.map((_,i)=>i).filter(i=>i<opp(i));
export const axisFaces=shell.map((_,i)=>i).concat(mid);
export const axes=axisFaces.map(i=>shell[i].normal);
export const cut=.06/.7, angle=2*Math.PI/5;
const mask=p=>shell.reduce((m,{normal},i)=>dot(p,normal)>cut?m|(1<<i):m,0);
const reduced=axisFaces.reduce((m,i)=>m|(1<<i),0);
const split=(p,axis,sgn)=>p.flatMap((a,i)=>{
  const b=p[(i+1)%p.length],x=sgn*(dot(a,axis)-cut),y=sgn*(dot(b,axis)-cut),out=[];
  if(x>=-eps)out.push(a);
  if((x>eps&&y< -eps)||(x< -eps&&y>eps))out.push(add(a,scale(sub(b,a),x/(x-y))));
  return out;
});
export const stickers=shell.flatMap(({normal,vertices},face)=>{
  let polys=[vertices];
  for(const {normal:a} of shell)polys=polys.flatMap(p=>{
    const d=p.map(v=>dot(v,a)-cut);
    return d.some(v=>v< -eps)&&d.some(v=>v>eps)?[split(p,a,1),split(p,a,-1)]:[p];
  });
  return polys.map(vertices=>{
    const mark=mean(vertices), bits=mask(mark), piece=bits&reduced?bits:0;
    return {vertices,face,normal,piece,bits,mark,moving:Boolean(piece)};
  });
});
const seams=new Map(), edge=(s,a,b)=>[s.piece,s.face,...[key(a),key(b)].sort()].join('/');
for(const s of stickers)for(const [i,p] of s.vertices.entries()){
 const tag=edge(s,p,s.vertices[(i+1)%s.vertices.length]);seams.set(tag,(seams.get(tag)??0)+1);
}
for(const s of stickers)s.lines=s.vertices.map((p,i)=>seams.get(edge(s,p,s.vertices[(i+1)%s.vertices.length]))===1);
const at=new Map(stickers.map((s,i)=>[key(s.normal)+':'+s.bits,i]));
const groups=new Map();
for(const [i,s] of stickers.entries()){
 if(!groups.has(s.piece))groups.set(s.piece,[]);
 groups.get(s.piece).push(i);
}
export const pieces=[...groups.values()];
for(const p of pieces)if(p.length===3){
 const [a,b,c]=p.map(i=>stickers[i].normal);
 if(dot(a,cross(b,c))<0)[p[1],p[2]]=[p[2],p[1]];
}
export const partOf=stickers.map(s=>groups.get(s.piece));
export const contains=({axis},s)=>{
 const i=axisFaces[axis];
 return axis<12?Boolean(s.bits&(1<<i)):!(s.bits&((1<<i)|(1<<opp(i))));
};
export const moves=axes.flatMap((_,axis)=>[-1,1].map(direction=>({axis,direction})));
export const maps=moves.map(m=>stickers.map((s,i)=>{
 if(!contains(m,s))return i;
 const rot=p=>rotate(p,axes[m.axis],m.direction*angle);
 return at.get(key(rot(s.normal))+':'+mask(rot(s.mark)));
}));
if(maps.some(p=>p.some(i=>i===undefined)||new Set(p).size!==stickers.length))throw Error('Invalid Pentultimate Master full-turn geometry.');
export const orbits=(()=>{
 const seen=new Set(),out=[];
 for(const p of pieces)if(!seen.has(p)){
  seen.add(p);const q=[p];out.push(q);
  for(const a of q)for(const g of maps){
   const b=partOf[g[a[0]]];
   if(!seen.has(b)){seen.add(b);q.push(b);}
  }
 }
 return out;
})();
export function validate(permutation){
 if(permutation?.length!==stickers.length||new Set(permutation).size!==stickers.length||permutation.some(i=>!Number.isInteger(i)||i<0||i>=stickers.length))
   throw RangeError('Invalid Pentultimate Master sticker permutation.');
 let twist=0,flip=0;
 for(const o of orbits){
   const at=new Map(o.map((p,i)=>[p,i])),loc=[];
   for(const piece of o){
     const home=partOf[permutation[piece[0]]],a=at.get(home);
     if(a===undefined)throw Error('A Pentultimate Master piece left its orbit.');
     const r=home.indexOf(permutation[piece[0]]);
     if(piece.some((dest,k)=>permutation[dest]!==home[(k+r)%home.length]))throw Error('A Pentultimate Master piece was split or reflected.');
     loc.push(a);if(piece.length===3)twist+=r;else if(piece.length===2)flip^=r;
   }
   let sign=0;
   for(let a=0;a<loc.length;a++)for(let b=0;b<a;b++)sign^=Number(loc[b]>loc[a]);
   if(sign)throw Error('A Pentultimate Master orbit has odd parity.');
 }
 if(flip)throw Error('Pentultimate Master edges must have even flip parity.');
 if(twist%3)throw Error('Pentultimate corner twists must sum to zero.');
 return permutation;
}
const palette=['#f6f5ec','#f6d431','#ed4553','#8450c2','#ec8a30','#2d8fc1','#37a65c','#ef8da8','#5bcbd3','#83b847','#ffe1a8','#72798f'];
export class PentultimateMaster{
 constructor({permutation}={}){
  this.permutation=validate(Array.from(permutation??stickers.keys()));
 }
 get solved(){return this.permutation.every((i,j)=>i===j);}
 get faces(){return stickers.map((s,i)=>({...s,color:palette[stickers[this.permutation[i]].face]}));}
 snapshot(){return {permutation:this.permutation.slice()};}
 turn(move){
  if(!Number.isInteger(move?.axis)||!axes[move.axis]||![-1,1].includes(move.direction))return false;
  const p=maps[move.axis*2+Number(move.direction>0)],next=[];
  p.forEach((j,i)=>next[j]=this.permutation[i]);this.permutation=next;return true;
 }
 scramble(random=Math.random,length=32){
  if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
  const out=[];
  while(out.length<length){
   const available=moves.filter(m=>m.axis!==out.at(-1)?.axis);
   out.push(available[Math.floor(random()*available.length)]);
  }
  return out;
 }
}
