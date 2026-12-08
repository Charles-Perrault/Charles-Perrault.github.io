import { moveDefs, info, orientations, poseSlot, transition, rotor, axes, lensSlots, basis, transform,dot,rotate,normals } from './geometry.mjs';
export { moveDefs,info,orientations,poseSlot,rotor,transform,dot,rotate,normals,lensSlots };
const lookup=new Map(moveDefs.map(({axis,direction},i)=>[axis+':'+direction,i]));
export const home=()=>new Uint8Array(info.length);
export const solved=s=>s.every(x=>x===0);
export function capture(s,axis){
 if(!axes[axis])throw new Error('That cap does not exist.');
 return info.flatMap((_,i)=>info[poseSlot[s[i]][i]].mask&(1<<axis)?[i]:[]);
}
export function turn(s,{axis,direction}){
 const j=lookup.get(axis+':'+direction);
 if(j===undefined)throw new Error('Only 180° edge or signed 120° vertex turns are legal.');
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
 for(let i=1;i<21;i++){
    if(findSlot(s[i],i)!==i||![0,...rotor.filter(r=>r.axis===i-1).map(r=>r.pose)].includes(s[i]))
     throw new Error('A rotor cap is not in its own fixture.');
 }
 return Uint8Array.from(s);
}
