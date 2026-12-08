// Steve Marshall’s Fused Junior Cubes, independently reconstructed from pCubes.
// The 3×3 and 2×2 have unequal physical cubelet widths, 2 and 4 archive units.
import {faceCoordinates,solvedColors} from '../cube.mjs';
export const axes=[[1,0,0],[0,1,0],[0,0,1]];
export const jointCenter=[1/3,-1/3,1/3],jointRadius=2/3;
const colors=[['#ed4d53','#f38a37'],['#467de2','#39b377'],['#f6d749','#efeee8']];
const centers=[[2/3,-2/3,2/3],[-1/3,1/3,-1/3]],sideLengths=[2/3,4/3];
const proper=([x,y,z],core)=>core===0?[y,-x,z]:[-x,y,-z];
const key=p=>p.join(',');
const stickerKey=(p,n)=>key(p)+'|'+key(n);
export function world(p,core,vector=false){
  const q=proper(p,core);return vector?q:q.map((v,i)=>v*sideLengths[core]+centers[core][i]);
}
export const worldPalette=n=>{const a=n.findIndex(Boolean);return colors[a][Number(n[a]>0)];};
export const worldLabel=m=>(m.core===0?'A:':'B:')+m.label;
const rotate=(p,axis,quarter)=>{
  const q=p.slice(),a=(axis+1)%3,b=(axis+2)%3;
  for(let t=0;t<(quarter+4)%4;t++)[q[a],q[b]]=[-q[b],q[a]];
  return q;
};
function chamber(size,core){
  const half=(size-1)/2,coords=Array.from({length:size},(_,i)=>i-half);
  const stickers=faceCoordinates.flatMap(({row,col,normal},face)=>coords.flatMap(a=>coords.map(b=>({
    position:normal.map((v,i)=>v*half+a*row[i]+b*col[i]),normal,face,
  }))));
  const positions=new Map(),at=new Map();
  for(const [i,{position,normal}] of stickers.entries()){
    const k=key(position);if(!positions.has(k))positions.set(k,[]);positions.get(k).push(i);
    at.set(stickerKey(position,normal),i);
  }
  const specs=[['U',1,half,-1],['R',0,half,-1],['F',2,half,-1]];
  const moves=specs.flatMap(([face,axis,layer,sense])=>[1,-1,2].map(turns=>{
    const label=face+(turns===2?'2':turns===-1?"'":''),quarter=sense*turns;
    const map=Uint8Array.from(stickers,({position,normal},i)=>position[axis]===layer
      ?at.get(stickerKey(rotate(position,axis,quarter),rotate(normal,axis,quarter))):i);
    return Object.freeze({core,axis,layer,face,turns,quarter,label,map});
  }));
  const byLabel=new Map(moves.map(m=>[m.label,m]));
  const createState=()=>Uint8Array.from(stickers,(_,i)=>i);
  const isSolved=state=>state.length===stickers.length&&state.every((v,i)=>v===i);
  const inverse=m=>byLabel.get(m.face+(m.turns===2?'2':m.turns===1?"'":''));
  function turn(state,move){
    const m=byLabel.get(typeof move==='string'?move:move?.label);if(!m)return false;
    const previous=state.slice();m.map.forEach((dst,src)=>state[dst]=previous[src]);return true;
  }
  function validState(state){
    if(!(Array.isArray(state)||ArrayBuffer.isView(state))||state.length!==stickers.length||
      !Array.from(state).every(n=>Number.isInteger(n)&&n>=0&&n<stickers.length)||new Set(state).size!==stickers.length)return false;
    for(const slots of positions.values()){
      const p=key(stickers[state[slots[0]]].position);
      if(positions.get(p).length!==slots.length||slots.some(i=>key(stickers[state[i]].position)!==p))return false;
    }
    return true;
  }
  return {size,coords,half,stickers,positions,at,moves,byLabel,createState,isSolved,inverse,turn,validState};
}
export const chambers=[chamber(3,0),chamber(2,1)];
export const moves=chambers.flatMap(c=>c.moves);
const byLabel=new Map(moves.map(m=>[worldLabel(m),m]));
export const moveFromLabel=label=>byLabel.get(label);
export const inverse=m=>chambers[m.core].inverse(chambers[m.core].byLabel.get(m.label));
export const angle=m=>m.quarter*Math.PI/2;
export const createState=()=>chambers.map(c=>c.createState());
export const isSolved=state=>state?.length===2&&state.every((s,i)=>chambers[i].isSolved(s));
export function turn(state,move){
  const m=byLabel.get(typeof move==='string'?move:move?.label&&worldLabel(move));
  return !!m&&chambers[m.core].turn(state[m.core],m);
}
export function fromState(data){
  if(!Array.isArray(data)||data.length!==2||data.some((p,i)=>!chambers[i].validState(p))){
    throw RangeError('Invalid Fused Junior Cubes chamber snapshot.');
  }
  return data.map(p=>Uint8Array.from(p));
}
export function virtualPocket(state){
  return {stickerAt:(face,row,col)=>solvedColors[chambers[1].stickers[state[face*4+row*2+col]].face]};
}
export function scramble(state,length=35,random=Math.random){
  const word=[],copy=fromState(state);
  for(let i=0;i<length;i++){
    const previous=word.at(-1),pool=moves.filter(m=>m.core!==previous?.core||m.axis!==previous.axis||m.layer!==previous.layer);
    const m=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
    word.push(m);turn(copy,m);
  }
  if(isSolved(copy))word.push(moves.find(m=>m.core!==word.at(-1)?.core));
  return word;
}
const normals=axes.flatMap(n=>[n,n.map(v=>-v)]);
export const bodyCells=chambers.flatMap(({half,coords},core)=>coords.flatMap(x=>coords.flatMap(y=>coords.map(z=>[x,y,z])))
  .filter(p=>p.includes(half)).map(position=>({core,position})));
const byCell=new Map(bodyCells.map(({core,position})=>[core+':'+key(position),{core,position}]));
export function bodyFaces({core,position}){
  return normals.map(normal=>{
    const axis=normal.findIndex(Boolean),a=(axis+1)%3,b=(axis+2)%3,center=position.map((v,i)=>v+normal[i]*.5);
    const quad=(gap,d=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
      const p=center.slice();p[a]+=(.5-gap)*u;p[b]+=(.5-gap)*v;p[axis]+=d*normal[axis];return p;
    });
    const at=chambers[core].at.get(stickerKey(position,normal)),neighbor=position.map((v,i)=>v+normal[i]);
    return {normal,center,at,points:quad(0),ink:at===undefined?null:quad(.035,.004),
      other:byCell.get(core+':'+key(neighbor)),fixed:neighbor.every(x=>x>=-chambers[core].half&&x<chambers[core].half)};
  });
}
