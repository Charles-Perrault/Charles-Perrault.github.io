import {Pentultimate,axes,orbits,stickers,shell,contains,cut,angle,maps as baseMaps,moves,partOf} from '../pentultimate/model.mjs';
import {add,cross,dot,rotate,scale} from '../fto/renderer.mjs';
export {axes,stickers,shell,contains,cut,angle,moves};
export const centers=orbits[1].flat();
const near=a=>shell.map((n,i)=>Math.abs(dot(n.normal,a)-1/Math.sqrt(5))<1e-8?i:null).filter(i=>i!==null);
const around=(axis,faces)=>{
 const a=shell[faces[0]].normal,b=cross(axis,a);
 return faces.sort((x,y)=>{
   const az=i=>Math.atan2(dot(shell[i].normal,b),dot(shell[i].normal,a)-.2);
   return az(x)-az(y);
 });
};
export const marks=centers.flatMap(pos=>{
 const s=stickers[pos];
 return around(s.normal,near(s.normal)).map(face=>({pos,face,neighbor:shell[face].normal,axis:s.normal}));
});
export const markerSlots=marks.map(({pos},i)=>marks.flatMap((q,k)=>q.pos===pos?[k]:[]));
const pmark=(q,p)=>marks.findIndex(x=>x.pos===q&&dot(p,x.neighbor)>1-1e-8);
export const markerMaps=moves.map((move,j)=>{
 const r=axes[move.axis],a=angle*move.direction;
 return marks.map(({pos,neighbor},i)=>contains(move,stickers[pos])?pmark(baseMaps[j][pos],rotate(neighbor,r,a)):i);
});
if(markerMaps.some(p=>new Set(p).size!==marks.length||p.some(i=>i<0)))throw Error('Super markers did not close under valid turns.');
const idMarks=marks.map((_,i)=>i);
export function validate(snapshot){
 const model=new Pentultimate(snapshot?.base);
 const m=Array.from(snapshot?.marks??[]);
 if(m.length!==idMarks.length||new Set(m).size!==m.length||m.some(i=>!Number.isInteger(i)||i<0||i>=m.length))throw Error('Invalid Super center markers.');
 for(const pos of centers){
   const group=marks.flatMap((q,i)=>q.pos===pos?[i]:[]),src=markerSlots[m[group[0]]];
   if(marks[src[0]].pos!==model.permutation[pos]||group.some((k,i)=>m[k]!==src[(src.indexOf(m[group[0]])+i)%5]))
     throw Error('A Super center was reflected, split, or assigned to the wrong slot.');
 }
 return {base:model.snapshot(),marks:m};
}
export class PentultimateSuper{
 constructor(snapshot){
   const init=snapshot===undefined?{base:new Pentultimate().snapshot(),marks:[...idMarks]}:validate(snapshot);
   this.base=new Pentultimate(init.base);this.markers=init.marks;
 }
 get solved(){return this.base.solved&&this.markers.every((x,i)=>x===i);}
 get faces(){return this.base.faces;}
 snapshot(){return {base:this.base.snapshot(),marks:[...this.markers]};}
 turn(m){
   if(!this.base.turn(m))return false;
   const p=markerMaps[2*m.axis+Number(m.direction>0)],n=[];p.forEach((j,i)=>n[j]=this.markers[i]);this.markers=n;
   return true;
 }
 scramble(...a){return this.base.scramble(...a);}
}
