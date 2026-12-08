// The archive removes one end layer from a cut 3×3×3, but retains every
// quarter-turn axis. All occupied cubies remain on the original full lattice.
import {keepCell,variants} from './variant-config.mjs';
const requested=new URLSearchParams(globalThis.location?.search).get('mode');
export const mode=Object.hasOwn(variants,requested)?requested:'2x3x3';
const permutes=[[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]];
const frames=[];
for(const [i,perm] of permutes.entries())for(let mask=0;mask<8;mask++){
 const sign=perm.map((_,j)=>mask&(1<<j)?-1:1);
 if(sign.reduce((a,b)=>a*b)!==(i<3?1:-1))continue;
 frames.push({perm,sign});
}
export const poseVector=(p,pose)=>p.map((_,j)=>frames[pose].sign[j]*p[frames[pose].perm[j]]);
const basis=[[1,0,0],[0,1,0],[0,0,1]];
const code=points=>points.flat().join(',');
const byMatrix=new Map(frames.map((_,i)=>[code(basis.map(v=>poseVector(v,i))),i]));
const rotate90=(p,axis)=>p.map((v,j)=>j===axis?v:j===(axis+1)%3?-p[(axis+2)%3]:p[(axis+1)%3]);
const compose=(a,b)=>composition[a][b];
const composition=frames.map((_,a)=>frames.map((_,b)=>byMatrix.get(code(basis.map(v=>poseVector(poseVector(v,b),a))))));
const rotations=basis.map((_,axis)=>{
 const q=byMatrix.get(code(basis.map(p=>rotate90(p,axis))));
 return [0,q,compose(q,q),compose(q,compose(q,q))];
});
const palette=[[.88,.23,.26],[.93,.48,.15],[.16,.42,.86],[.17,.64,.32],[.97,.82,.14],[.95,.95,.92]];
const lattice=[-1,0,1], size=.485;
export const pieces=lattice.flatMap(x=>lattice.flatMap(y=>lattice.filter(z=>keepCell(x,y,z,mode)).map(z=>{
 const center=[x,y,z];
 const faces=basis.flatMap((_,axis)=>[-1,1].map((sign,index)=>{
  const normal=basis[axis].map(v=>v*sign), a=(axis+1)%3,b=(axis+2)%3;
  const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
   const p=center.slice();p[axis]+=sign*size;p[a]+=u*size;p[b]+=v*size;return p;
  });
  return {points,normal,color:palette[axis*2+index]};
 }));
 return {center,faces};
})));
const position=(id,pose)=>positions[id][pose];
const positions=pieces.map(({center})=>frames.map((_,i)=>poseVector(center,i)));
export const moves=basis.flatMap((normal,axis)=>lattice.flatMap((layer,l)=>{
 const base=axis*9+l*3;
 return [1,2,3].map(steps=>({axis:normal,axisId:axis,layer,steps,
  radians:(steps===3?-1:steps)*Math.PI/2,
  label:'XYZ'[axis]+(['−','m','+'][l])+' '+(steps===3?'−90':steps*90)+'°',
  inverse:base+3-steps,quarter:steps===1,group:axis*3+l}));
}));
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(pose=>pose===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(pose=>Number.isInteger(pose)&&pose>=0&&pose<24)&&
 new Set(state.map((pose,i)=>code(position(i,pose)))).size===pieces.length;
export function moving(state,id){
 const move=moves[id];if(!move)return null;
 const flags=state.map((pose,i)=>position(i,pose)[move.axisId]===move.layer);
 return flags.some(Boolean)?flags:null;
}
export function turn(state,id){
 const move=moves[id], flags=moving(state,id);
 if(!flags)return null;
 const rotation=rotations[move.axisId][move.steps];
 return state.map((pose,i)=>flags[i]?compose(rotation,pose):pose);
}
export function scramble(state,length,random=Math.random){
 const path=[];
 for(let i=0;i<length;i++){
  const options=moves.flatMap((move,id)=>move.group!==moves[path.at(-1)]?.group&&moving(state,id)?[id]:[]);
  const move=options[Math.floor(random()*options.length)], next=turn(state,move);
  if(i===length-1&&solved(next)){path.push(options.find(id=>id!==move));break;}
  path.push(move);state=next;
 }
 return path;
}
// An orientation of one representative per orbit encodes both an occupied
// coordinate (the representative transformed about the origin) and its 3D
// sticker frame. Empty positions need no fictitious colors or permutations.
const representatives=[[0,0,0],[0,0,1],[0,1,1],[1,1,1]];
const orbit=pieces.map(({center})=>center.filter(Boolean).length);
const alignment=pieces.map(({center},i)=>frames.findIndex((_,pose)=>code(poseVector(representatives[orbit[i]],pose))===code(center)));
export const pointers=state=>state.map((pose,i)=>orbit[i]*24+compose(pose,alignment[i]));
export const permutation=id=>{
 const move=moves[id], rotation=rotations[move.axisId][move.steps];
 return Uint16Array.from({length:96},(_,marker)=>{
  const orbit=Math.floor(marker/24),pose=marker%24;
  const pos=poseVector(representatives[orbit],pose);
  return orbit*24+(pos[move.axisId]===move.layer?compose(rotation,pose):pose);
 });
};
