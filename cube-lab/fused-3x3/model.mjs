// Two archived six-unit-wide cubes, centered at (-1,1,1) and (1,-1,-1),
// overlap in a four-unit black joint. Two archive units make one cubelet.
import {defineBandagePuzzle} from '../fused-fork/kernel.mjs';
export const local=defineBandagePuzzle([]);
export const axes=[[1,0,0],[0,1,0],[0,0,1]];
const palette=[['#ed4e4b','#f58b37'],['#427de2','#3ab476'],['#f4d84f','#efeee8']];
const coords=[-1,0,1],center=[[-.5,.5,.5],[.5,-.5,-.5]];
const align=([x,y,z],core)=>core===0?[-z,y,x]:[x,-y,-z];
export function world(p,core,vector=false){
  const q=align(p,core);
  return vector?q:q.map((v,j)=>v+center[core][j]);
}
export const worldPalette=n=>{const a=n.findIndex(Boolean);return palette[a][Number(n[a]>0)];};
export const worldLabel=m=>(m.core===0?'A:':'B:')+m.label;
export const localMoves=local.moves.filter(m=>m.side===1);
export const moves=[0,1].flatMap(core=>localMoves.map(m=>({...m,core})));
const byLabel=new Map(moves.map(m=>[worldLabel(m),m]));
export const moveFromLabel=name=>byLabel.get(name);
export const normalize=m=>byLabel.get(typeof m==='string'?m:m?.label&&worldLabel(m));
export const inverse=m=>worldMove(m.core,local.inverseMove(m));
export const worldMove=(core,m)=>byLabel.get(worldLabel({...m,core}));
export const angle=m=>-m.turns*Math.PI/2;
export const createState=()=>[local.createState(),local.createState()];
export const isSolved=state=>state?.length===2&&state.every(local.isSolved);
export function turn(state,move){
  const m=normalize(move);return !!m&&local.turn(state[m.core],m);
}
export function fromState(input){
  if(!Array.isArray(input)||input.length!==2||!input.every(local.validState))throw RangeError('Invalid Fused 3×3×3 chamber state.');
  return input.map(s=>Uint8Array.from(s));
}
export function scramble(state,length=35,random=Math.random){
  const plan=[],copy=fromState(state);
  for(let i=0;i<length;i++){
    const last=plan.at(-1),pool=moves.filter(m=>!(m.core===last?.core&&m.axis===last?.axis));
    const m=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
    plan.push(m);turn(copy,m);
  }
  if(isSolved(copy))plan.push(moves.find(m=>m.core!==plan.at(-1)?.core));
  return plan;
}
const coordinates=coords.flatMap(x=>coords.flatMap(y=>coords.map(z=>[x,y,z])));
export const bodyCells=[0,1].flatMap(core=>coordinates.filter(p=>p.includes(1)).map(position=>({core,position})));
const key=p=>p.join(',');
const centerByWorld=new Map(bodyCells.map(({core,position})=>[key(world(position,core)),{core,position}]));
const signedNormals=axes.flatMap(u=>[u,u.map(v=>-v)]);
const stickerAt=new Map(local.stickers.map(({position,normal},i)=>[key(position)+'|'+key(normal),i]));
export function bodyFaces({core,position}){
  return signedNormals.map(normal=>{
    const axis=normal.findIndex(Boolean),a=(axis+1)%3,b=(axis+2)%3,c=position.map((x,i)=>x+.5*normal[i]);
    const make=(gap,d=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
      const p=c.slice();p[a]+=(.5-gap)*u;p[b]+=(.5-gap)*v;p[axis]+=d*normal[axis];return p;
    });
    const at=stickerAt.get(key(position)+'|'+key(normal)),other=world(position.map((x,i)=>x+normal[i]),core);
    return {normal,at,center:c,points:make(0),ink:at===undefined?null:make(.035,.004),
      other:centerByWorld.get(key(other)),fixed:other.every(x=>Math.abs(x)<1)};
  });
}
