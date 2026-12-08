import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
export {add,cross,dot,scale,sub};
export const H=3,HUB=2,coord=[[1,0,0],[0,1,0],[0,0,1]];
const values=[-1,0,1],signs=[-1,1];
const palette=['#e84f51','#f79540','#5183df','#388c52','#f2d54c','#f4f1ea'];
const key=p=>p.join(',');
export const cells=values.flatMap(x=>values.flatMap(y=>x===1&&y===-1?[]:values.map(z=>({p:[x,y,z]}))));
export const byCell=new Map(cells.map(({p},i)=>[key(p),i]));
export const center=id=>scale(cells[id].p,2);
const dir=(axis,side)=>scale(coord[axis],side);
const faceKey=(id,axis,side)=>id+':'+axis+':'+side;
export const stickers=cells.flatMap(({p},id)=>coord.flatMap((_,axis)=>signs.flatMap(side=>
  byCell.has(key(add(p,dir(axis,side))))?[]:[{id,axis,side,ink:palette[2*axis+Number(side>0)]}])));
const at=new Map(stickers.map(({id,axis,side},i)=>[faceKey(id,axis,side),i]));
export const sticker=(id,axis,side)=>at.get(faceKey(id,axis,side));
export const axes=[
  {axis:1,side:1,n:[0,1,0],pivot:[0,0,0],name:'U',order:4},
  {axis:0,side:-1,n:[-1,0,0],pivot:[0,0,0],name:'L',order:4},
  {axis:1,side:-1,n:[0,-1,0],pivot:[-1,0,0],name:'D2',order:2},
  {axis:0,side:1,n:[1,0,0],pivot:[0,1,0],name:'R2',order:2},
];
export const moves=axes.flatMap((_,axis)=>[-1,1].map(direction=>Object.freeze({axis,direction})));
export const label=({axis,direction})=>axes[axis].name+(axis<HUB&&direction>0?'′':'');
export const inverse=m=>({axis:m.axis,direction:-m.direction});
export const angle=m=>m.direction*Math.PI*2/axes[m.axis].order;
export function spin(p,m,fraction=1,vector=false){
  const {n,pivot}=axes[m.axis],origin=vector?[0,0,0]:pivot,r=sub(p,origin),a=angle(m)*fraction;
  return add(origin,add(add(scale(r,Math.cos(a)),scale(cross(n,r),Math.sin(a))),scale(n,dot(n,r)*(1-Math.cos(a)))));
}
export function selects(id,m){
  const {axis,side}=axes[m.axis];return cells[id].p[axis]===side;
}
export const home=()=>Uint8Array.from(stickers,(_,i)=>i);
export const destinations=moves.map(m=>Uint8Array.from(stickers,({id,axis,side},i)=>{
  if(!selects(id,m))return i;
  const dest=byCell.get(key(spin(center(id),m).map(v=>Math.round(v/2)))),n=spin(dir(axis,side),m,1,true).map(Math.round);
  const j=n.findIndex(Boolean),to=sticker(dest,j,n[j]);
  if(to===undefined)throw Error('Twinomino cut moved an exterior sticker to an interior face.');
  return to;
}));
export function turn(state,m){
  if(!Number.isInteger(m?.axis)||!axes[m.axis]||!signs.includes(m.direction))return null;
  const out=state.slice();
  destinations[2*m.axis+Number(m.direction>0)].forEach((to,from)=>out[to]=state[from]);
  return out;
}
export const isExact=state=>state.length===stickers.length&&state.every((v,i)=>v===i);
export const isSolved=state=>state.length===stickers.length&&state.every((v,i)=>stickers[v]?.ink===stickers[i].ink);
export function fromState(state){
  if(!(Array.isArray(state)||ArrayBuffer.isView(state))||state.length!==stickers.length||
    new Set(state).size!==state.length||!Array.from(state).every(v=>Number.isInteger(v)&&v>=0&&v<state.length)){
    throw RangeError('Invalid Twinomino state.');
  }
  const owners=new Map();
  for(const [{id},i] of stickers.map((x,i)=>[x,i])){
    const p=stickers[state[i]].id;
    if(owners.has(id)&&owners.get(id)!==p)throw RangeError('Stickers of one Twinomino tile cannot separate.');
    owners.set(id,p);
  }
  return Uint8Array.from(state);
}
export function scramble(state,length=35,random=Math.random){
  const word=[];
  for(let i=0;i<length;i++){
    const pool=moves.filter(m=>m.axis!==word.at(-1)?.axis),m=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
    word.push(m);state=turn(state,m);
  }
  if(isSolved(state))word.push(moves.find(m=>m.axis!==word.at(-1)?.axis));
  return word;
}
export const ink=(state,slot)=>stickers[state[slot]].ink;
