import {PentultimateMaster,axes,shell,angle,cut,contains,moves,orbits as baseOrbits,stickers as baseStickers,maps as baseMaps} from '../pentultimate-master/model.mjs';
import {add,cross,dot,rotate,scale} from '../fto/renderer.mjs';
import {sub} from "../shape-mods/geometry.mjs";
export {axes,shell,angle,cut,contains,moves,baseOrbits,baseStickers,baseMaps};
const eps=1e-8, mean=p=>scale(p.reduce(add,[0,0,0]),1/p.length), mask=p=>shell.reduce((m,{normal},i)=>dot(p,normal)>cut?m|(1<<i):m,0);
const key=p=>p.map(v=>Math.round(v*1e8)).join(',');
function clip(p,n){
 const q=[];
 for(const [i,a] of p.entries()){
  const b=p[(i+1)%p.length],x=dot(a,n),y=dot(b,n);
  if(x>=-eps)q.push(a);
  if(x*y< -eps*eps)q.push(add(a,scale(sub(b,a),x/(x-y))));
 }
 return q;
}
const findNeighbors=f=>shell.map((_,i)=>i).filter(i=>Math.abs(dot(shell[f].normal,shell[i].normal)-1/Math.sqrt(5))<eps);
const subtile=[];
for(const [i,s] of baseStickers.entries()){
 const {vertices,face,normal,bits}=s,neigh=findNeighbors(face);
 for(const ink of neigh){
  const v=neigh.filter(j=>j!==ink).reduce((p,j)=>clip(p,sub(shell[ink].normal,shell[j].normal)),vertices);
  if(v.length<3||Math.hypot(...v.reduce((a,b,k)=>add(a,cross(b,v[(k+1)%v.length])),[0,0,0]))<eps)continue;
  const lines=v.map((p,j)=>vertices.some((a,k)=>{
   if(!s.lines[k])return false;
   const u=sub(vertices[(k+1)%vertices.length],a),q=v[(j+1)%v.length];
   return Math.hypot(...cross(u,sub(p,a)))<eps&&Math.hypot(...cross(u,sub(q,a)))<eps;
  }));
  subtile.push({base:i,vertices:v,face,normal,bits,ink,mark:mean(v),moving:true,lines});
 }
}
export const stickers=subtile;
const k=(normal,bits,ink)=>key(normal)+':'+bits+':'+key(ink);
const at=new Map(stickers.map((s,i)=>[k(s.normal,s.bits,shell[s.ink].normal),i]));
export const maps=moves.map((m,j)=>stickers.map((s,i)=>{
 if(!contains(m,s))return i;
 const turn=p=>rotate(p,axes[m.axis],m.direction*angle);
 return at.get(k(turn(s.normal),mask(turn(s.mark)),turn(shell[s.ink].normal)));
}));
if(maps.some(p=>p.some(i=>i===undefined)||new Set(p).size!==stickers.length))throw Error('Invalid Master Ultimate sectors.');
export const groups=baseStickers.map((_,i)=>stickers.flatMap((s,k)=>s.base===i?[k]:[]));
export const parts=baseOrbits.map(o=>o.map(p=>p.flatMap(i=>groups[i])));
export const centerGroups=baseOrbits[1].flat().map(slot=>{
 const n=baseStickers[slot].normal,g=groups[slot].slice();
 const a=shell[stickers[g[0]].ink].normal,b=cross(n,a);
 const az=i=>Math.atan2(dot(shell[stickers[i].ink].normal,b),dot(shell[stickers[i].ink].normal,a)-.2);
 return g.sort((i,j)=>az(i)-az(j));
});
export function centerPhases(p){return centerGroups.map(q=>q.indexOf(p[q[0]]));}
const reachable=parts.flat().map(piece=>{
 const sig=p=>p.join(), codes=new Set(),todo=[piece];
 codes.add(sig(piece));
 for(const q of todo)for(const m of maps){
   const s=q.map(i=>m[i]),k=sig(s);if(!codes.has(k)){codes.add(k);todo.push(s);}
 }
 return codes;
});
export const poseCounts=reachable.map(p=>p.size);
const projection=permutation=>groups.map(g=>stickers[permutation[g[0]]].base);
export function validate(snapshot){
 const p=snapshot?.permutation;
 if(!Array.isArray(p)||p.length!==stickers.length||new Set(p).size!==p.length||p.some(i=>!Number.isInteger(i)||i<0||i>=p.length))
   throw Error('Invalid Ultimate panel permutation.');
 const base=new PentultimateMaster({permutation:projection(p)});
 const positions=[];
 p.forEach((source,dest)=>positions[source]=dest);
 if(parts.flat().some((piece,i)=>!reachable[i].has(piece.map(k=>positions[k]).join())))
   throw Error('An Ultimate piece was split, reflected, or turned illegally.');
 return base;
}
export const palette=['#f6f5ec','#f6d431','#ed4553','#8450c2','#ec8a30','#2d8fc1','#37a65c','#ef8da8','#5bcbd3','#83b847','#ffe1a8','#72798f'];
export class PentultimateMasterUltimate{
 constructor(snapshot){
   this.permutation=snapshot===undefined?Array.from(stickers.keys()):Array.from(snapshot?.permutation??[]);
   this.base=snapshot===undefined?new PentultimateMaster():validate({permutation:this.permutation});
 }
 get solved(){return this.permutation.every((x,i)=>x===i);}
 get faces(){return stickers.map((s,i)=>({...s,color:palette[stickers[this.permutation[i]].ink]}));}
 snapshot(){return {permutation:this.permutation.slice()};}
 turn(m){
   if(!this.base.turn(m))return false;
   const p=maps[m.axis*2+Number(m.direction>0)],next=[];
   p.forEach((j,i)=>next[j]=this.permutation[i]);this.permutation=next;return true;
 }
 scramble(...args){return this.base.scramble(...args);}
}
