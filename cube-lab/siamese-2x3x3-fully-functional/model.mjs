import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
export {add,cross,dot,scale,sub};
export const H=2,coord=[[1,0,0],[0,1,0],[0,0,1]],HUB=4,arms=[0,1];
const sign=[-1,1],xy=[-2,0,2],colors=['#e84f51','#f79540','#5183df','#388c52','#f2d54c','#f4f1ea'];
export const pivot=i=>i===0?[1,1,0]:[-1,-1,0];
export const world=([x,y,z],i,vector=false)=>{
  const q=i===0?[x,y,z]:[-x,-y,z];
  return vector?q:add(q,pivot(i));
};
export const homeColor=n=>colors[2*n.findIndex(Boolean)+Number(n.some(v=>v>0))];
const key=(arm,p)=>arm+':'+p.join(',');
export const cells=arms.flatMap(arm=>xy.flatMap(x=>xy.flatMap(y=>x!==2&&y!==2?[]:sign.map(z=>({arm,p:[x,y,z]})))));
export const ARM_COUNT=cells.length;
const lookup=new Map(cells.map(({arm,p},i)=>[key(arm,p),i]));
export const stickers=cells.flatMap(({p,arm},id)=>p.flatMap((s,axis)=>s?[{
  id,axis,ink:homeColor(world(scale(coord[axis],Math.sign(s)),arm,true)),
}]:[]));
const bySticker=new Map(stickers.map(({id,axis},i)=>[3*id+axis,i]));
export const sticker=(id,axis)=>bySticker.get(3*id+axis);
export const hubLayer=id=>id<ARM_COUNT+4?-1:1;
export const axes=[
  ...arms.flatMap(arm=>[0,1].map(axis=>({
    kind:'arm',arm,axis,n:world(coord[axis],arm,true),pivot:pivot(arm),name:['A','B'][arm]+['R','U'][axis],
  }))),
  ...sign.map(z=>({kind:'hub',z,n:[0,0,1],pivot:[0,0,0],name:z<0?'Bottom':'Top'})),
];
export const moves=axes.flatMap((_,axis)=>[-1,1].map(direction=>Object.freeze({axis,direction})));
export const label=({axis})=>axes[axis].name;
export const inverse=m=>({axis:m.axis,direction:-m.direction});
export const angle=m=>m.direction*Math.PI;
export function spin(p,m,fraction=1,vector=false){
  const {n,pivot}=axes[m.axis],origin=vector?[0,0,0]:pivot,r=sub(p,origin),a=angle(m)*fraction;
  return add(origin,add(add(scale(r,Math.cos(a)),scale(cross(n,r),Math.sin(a))),scale(n,dot(n,r)*(1-Math.cos(a)))));
}
export function selects(id,m){
  const a=axes[m.axis];
  if(id>=ARM_COUNT)return a.kind==='hub'&&a.z===hubLayer(id);
  const {p,arm}=cells[id];
  return a.kind==='hub'?a.z===p[2]:a.arm===arm&&p[a.axis]===2;
}
export const home=()=>Uint8Array.from(stickers,(_,i)=>i);
export const destinations=moves.map(m=>Uint8Array.from(stickers,({id,axis},i)=>{
  if(!selects(id,m))return i;
  const a=axes[m.axis],{p,arm}=cells[id];
  if(a.kind==='hub')return sticker(lookup.get(key(1-arm,p)),axis);
  return sticker(lookup.get(key(arm,p.map((x,i)=>i===a.axis?x:-x))),axis);
}));
export function turn(state,m){
  if(!Number.isInteger(m?.axis)||!axes[m.axis]||!sign.includes(m.direction))return null;
  const out=state.slice();
  destinations[2*m.axis+Number(m.direction>0)].forEach((to,from)=>out[to]=state[from]);
  return out;
}
export const isExact=state=>state.length===stickers.length&&state.every((v,i)=>v===i);
export const isSolved=state=>state.length===stickers.length&&state.every((v,i)=>stickers[v]?.ink===stickers[i].ink);
export function fromState(state){
  if(!(Array.isArray(state)||ArrayBuffer.isView(state))||state.length!==stickers.length||
    new Set(state).size!==state.length||!Array.from(state).every(v=>Number.isInteger(v)&&v>=0&&v<state.length)){
    throw RangeError('Invalid Siamese 2×3×3 Fully Functional state.');
  }
  for(const {id} of stickers){
    const facets=cells[id].p.flatMap((s,i)=>s?[sticker(id,i)]:[]),source=stickers[state[facets[0]]].id;
    if(facets.some(i=>stickers[state[i]].id!==source))throw RangeError('Stickers of one Siamese tile cannot separate.');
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
export const armInk=(state,id,axis)=>stickers[state[sticker(id,axis)]].ink;
export const hubInk=(_state,id)=>homeColor([0,0,hubLayer(id)]);
