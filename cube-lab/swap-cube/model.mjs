import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
export {add,cross,dot,scale,sub};
export const H=1,R=4.1,HUB=20,coord=[[1,0,0],[0,1,0],[0,0,1]],arms=[0,1,2,3,4];
const signs=[-1,1], order=[1,2,4,0,3,5];
const palette=['#e84f51','#f79540','#5183df','#388c52','#f2d54c','#f4f1ea'];
const mod=(n,q)=>(n%q+q)%q;
const trig=arms.map(i=>[Math.cos(i*2*Math.PI/5),Math.sin(i*2*Math.PI/5)]);
const tor=([x,y,z],i)=>[x*trig[i][0]-y*trig[i][1],x*trig[i][1]+y*trig[i][0],z];
export const pivot=i=>tor([0,-R,0],i);
export const world=(p,i,vector=false)=>add(tor(p,i),vector?[0,0,0]:pivot(i));
const color=(arm,face)=>{
  for(let i=0;i<mod(-arm,5);i++)face=order[face];
  return palette[face];
};
const key=(arm,p)=>arm+':'+p.join(',');
export const cells=arms.flatMap(arm=>signs.flatMap(x=>signs.flatMap(y=>signs.map(z=>({arm,p:[x,y,z]})))));
export const byCell=new Map(cells.map(({arm,p},i)=>[key(arm,p),i]));
export const sticker=(id,axis)=>3*id+axis;
export const stickers=cells.flatMap(({p,arm},id)=>p.map((s,axis)=>({
  id,axis,ink:color(arm,2*axis+Number(s>0)),
})));
export const axes=[
  ...arms.flatMap(arm=>[0,1].flatMap(axis=>signs.map(layer=>({
    kind:'arm',arm,axis,layer,n:world(coord[axis],arm,true),pivot:pivot(arm),
    name:String.fromCharCode(65+arm)+[['L','R'],['F','B']][axis][Number(layer>0)],
  })))),
  ...signs.map(z=>({kind:'hub',z,n:[0,0,1],pivot:[0,0,0],name:z<0?'Bottom swap':'Top swap'})),
];
export const moves=axes.flatMap((_,axis)=>[-1,1].map(direction=>Object.freeze({axis,direction})));
export const label=({axis,direction})=>axes[axis].name+(direction>0?'′':'');
export const inverse=m=>({axis:m.axis,direction:-m.direction});
export const angle=m=>m.direction*(m.axis<HUB?Math.PI/2:2*Math.PI/5);
export function spin(p,m,fraction=1,vector=false){
  const {n,pivot}=axes[m.axis],origin=vector?[0,0,0]:pivot,r=sub(p,origin),a=angle(m)*fraction;
  return add(origin,add(add(scale(r,Math.cos(a)),scale(cross(n,r),Math.sin(a))),scale(n,dot(n,r)*(1-Math.cos(a)))));
}
export function selects(id,m){
  const a=axes[m.axis],{p,arm}=cells[id];
  return a.kind==='hub'?p[2]===a.z:a.arm===arm&&p[a.axis]===a.layer;
}
function localTurn(p,a,d){
  const u=(a+1)%3,v=(a+2)%3,q=p.slice();q[u]=-d*p[v];q[v]=d*p[u];return q;
}
export const home=()=>Uint8Array.from(stickers,(_,i)=>i);
export const destinations=moves.map(m=>Uint8Array.from(stickers,({id,axis},i)=>{
  if(!selects(id,m))return i;
  const a=axes[m.axis],{p,arm}=cells[id];
  if(a.kind==='hub')return sticker(byCell.get(key(mod(arm+m.direction,5),p)),axis);
  return sticker(byCell.get(key(arm,localTurn(p,a.axis,m.direction))),localTurn(coord[axis],a.axis,m.direction).findIndex(Boolean));
}));
export function turn(state,m){
  if(!Number.isInteger(m?.axis)||!axes[m.axis]||!signs.includes(m.direction))return null;
  const out=state.slice();
  destinations[2*m.axis+Number(m.direction>0)].forEach((to,from)=>out[to]=state[from]);
  return out;
}
export const isExact=state=>state.length===stickers.length&&state.every((v,i)=>v===i);
const faces=arms.flatMap(arm=>coord.flatMap((_,axis)=>signs.map(s=>cells.flatMap(({arm:a,p},i)=>a===arm&&p[axis]===s?[sticker(i,axis)]:[]))));
export const isSolved=state=>state.length===stickers.length&&faces.every(slots=>slots.every(i=>stickers[state[i]]?.ink===stickers[state[slots[0]]]?.ink));
export function fromState(state){
  if(!(Array.isArray(state)||ArrayBuffer.isView(state))||state.length!==stickers.length||
    new Set(state).size!==state.length||!Array.from(state).every(v=>Number.isInteger(v)&&v>=0&&v<state.length)){
    throw RangeError('Invalid Swap Cube state.');
  }
  for(const {id} of stickers)if([1,2].some(k=>stickers[state[3*id+k]].id!==stickers[state[3*id]].id)){
    throw RangeError('Stickers of one Swap Cube corner cannot separate.');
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
