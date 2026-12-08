import { moveDefs, info, orientations, poseSlot, transition, rotor, axes, basis, transform,dot,rotate,normals } from './geometry.mjs';
export { moveDefs,info,orientations,poseSlot,rotor,transform,dot,rotate,normals };
const lookup=new Map(moveDefs.map(({axis,direction},i)=>[axis+':'+direction,i]));
export const home=()=>new Uint8Array(info.length);
export const solved=s=>s.every(x=>x===0);
export function capture(s,axis){
 if(!axes[axis])throw new Error('That cap does not exist.');
 return info.flatMap((_,i)=>info[poseSlot[s[i]][i]].mask&(1<<axis)?[i]:[]);
}
export function turn(s,{axis,direction}){
 const j=lookup.get(axis+':'+direction);
 if(j===undefined)throw new Error('Expected an edge 180°, vertex 120°, or face 90° detent.');
 return s.map((v,i)=>info[poseSlot[v][i]].mask&(1<<axis)?transition[v][j]:v);
}
export const apply=(s,w)=>w.reduce((p,m)=>turn(p,m),s);
export const invert=({axis,direction})=>({axis,direction:axis<12?1:-direction});
export const reverse=w=>w.slice().reverse().map(invert);
export const scramble=(n=48,random=Math.random)=>{
 const w=[];
 while(w.length<n){
   const m=moveDefs[Math.floor(random()*moveDefs.length)];
   if(m.axis!==w.at(-1)?.axis)w.push(m);
 }
 return w;
};
const findSlot=(v,i)=>poseSlot[v][i];
export function validate(s){
 if(s?.length!==info.length||Array.from(s).some(x=>!Number.isInteger(x)||x<0||x>=orientations.length))
   throw new Error('Invalid Junior Flower piece orientations.');
 if(new Set(Array.from(s,findSlot)).size!==info.length||s[0]!==0)
   throw new Error('Two pieces occupy the same Junior Flower slot or the core has moved.');
 return Uint8Array.from(s);
}
