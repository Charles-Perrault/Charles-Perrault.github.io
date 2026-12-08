// Triple Fused 3×3×3 Master (pCubes: xchemist). Units are the archive cuboid's
// half-width W. Three 3×3×3 chambers surround a three-plate shared hub.
import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
export {add,cross,dot,scale,sub};
export const H=1,D=1/3,R=4,R0=R-((4/3)*Math.sqrt(3)-(2-4/3))/Math.sqrt(2);
export const arms=[0,1,2],zAxis=[0,0,1],coord=[[1,0,0],[0,1,0],[0,0,1]],step=2/3;
export const paint=['#ec4850','#f28a39','#447ee2','#37b174','#f4d648','#f0eee6'];
const armColors=[[4,5,3,2,1,0],[1,0,4,5,3,2],[3,2,1,0,5,4]];
const hubPaint=[[1,3,5],[0,2,4]],wallPaint=[0,2,5];
const theta=i=>2*Math.PI*i/3, tor=(p,a)=>[Math.cos(a)*p[0]-Math.sin(a)*p[1],Math.sin(a)*p[0]+Math.cos(a)*p[1],p[2]];
export const pivot=i=>tor([0,-R0,0],theta(i));
export const world=(p,i,vector=false)=>add(tor(p,theta(i)+Math.PI/4),vector?[0,0,0]:pivot(i));
const coordinates=[-1,0,1], layers=[-1,0,1];
const cellName=(i,p)=>i+'|'+p.join(',');
export const cells=arms.flatMap(arm=>coordinates.flatMap(x=>coordinates.flatMap(y=>
  (x!==1||y!==1)?layers.filter(z=>z!==0||x!==0||y!==0).map(z=>({arm,p:[x,y,z]})):[],
)));
const byCell=new Map(cells.map(({arm,p},i)=>[cellName(arm,p),i]));
const rotations=[
  ...arms.flatMap(arm=>[0,1].map(axis=>({
    kind:'arm',arm,localAxis:axis,n:world(coord[axis],arm,true),pivot:pivot(arm),name:['A','B','C'][arm]+(axis===0?'L':'R'),
  }))),
  ...layers.map(z=>({kind:'hub',z,n:zAxis,pivot:[0,0,0],name:['Bottom','Ring','Top'][z+1]})),
];
export const axes=[...rotations.slice(0,6),...rotations.slice(0,6).map(a=>({...a,middle:true,name:a.name+'m'})),...rotations.slice(6)];
export const moves=axes.flatMap((a,axis)=>[-1,1].map(direction=>Object.freeze({axis,direction})));
export const label=({axis,direction})=>axes[axis].name+(direction>0?'′':'');
export const inverse=m=>({axis:m.axis,direction:-m.direction});
export const valid=m=>Number.isInteger(m?.axis)&&m.axis>=0&&m.axis<axes.length&&[-1,1].includes(m.direction);
export const angle=({axis,direction})=>direction*(axis<HUB?Math.PI/2:2*Math.PI/3);
export function rotate(p,n,a){return add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));}
export const spin=(p,m,fraction=1,vector=false)=>{
  const {pivot,n}=axes[m.axis],origin=vector?[0,0,0]:pivot;
  return add(origin,rotate(sub(p,origin),n,angle(m)*fraction));
};
export const ARM_COUNT=cells.length,HUB=12;
export function selects(id,m){
  const a=axes[m.axis];
  if(id>=ARM_COUNT)return a.kind==='hub'&&a.z===Math.floor((id-ARM_COUNT)/3)-1;
  const {p,arm}=cells[id];
  return a.kind==='hub'?a.z===p[2]:a.arm===arm&&p[a.localAxis]===(a.middle?0:-1);
}
const mod3=n=>(n+3)%3;
export const stickers=cells.flatMap(({p,arm},id)=>p.flatMap((s,i)=>s?[{id,side:i,s,ink:armColors[arm][2*i+Number(s>0)]}]:[]));
const offset=stickers.length;
export const bySticker=new Map(stickers.map(({id,side},i)=>[3*id+side,i]));
export const STATE_COUNT=offset+9;
export const home=()=>Uint8Array.from({length:STATE_COUNT},(_,i)=>i);
const turnLocal=(p,a,d)=>{
  const u=(a+1)%3,v=(a+2)%3,q=p.slice();
  q[u]=-d*p[v];q[v]=d*p[u];return q;
};
export const destinations=moves.map(m=>Uint8Array.from(home(),(_,i)=>{
  if(i>=offset){
    const id=ARM_COUNT+i-offset;if(!selects(id,m))return i;
    const base=offset+3*Math.floor((i-offset)/3);return base+mod3(i-base+m.direction);
  }
  const {id,side}=stickers[i];
  if(!selects(id,m))return i;
  const a=axes[m.axis],{arm,p}=cells[id];
  if(a.kind==='hub')return bySticker.get(3*byCell.get(cellName(mod3(arm+m.direction),p))+side);
  const slot=byCell.get(cellName(arm,turnLocal(p,a.localAxis,m.direction)));
  const n=turnLocal(coord[side],a.localAxis,m.direction);
  return bySticker.get(3*slot+n.findIndex(Boolean));
}));
export const isSolved=state=>state.length===STATE_COUNT&&state.every((v,i)=>v===i);
export function turn(state,m){
  if(!valid(m))return null;
  const out=state.slice(),p=destinations[2*m.axis+Number(m.direction>0)];
  p.forEach((to,from)=>out[to]=state[from]);return out;
}
export function fromState(state){
  if(!(Array.isArray(state)||ArrayBuffer.isView(state))||state.length!==STATE_COUNT||
    !Array.from(state).every(v=>Number.isInteger(v)&&v>=0&&v<STATE_COUNT)||new Set(state).size!==STATE_COUNT)throw RangeError('Invalid Triple Fused 3×3×3 Master state.');
  return Uint8Array.from(state);
}
export function scramble(state,length=35,random=Math.random){
  const word=[];
  for(let i=0;i<length;i++){
    const pool=moves.filter(m=>m.axis!==word.at(-1)?.axis);
    const m=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];word.push(m);state=turn(state,m);
  }
  if(isSolved(state))word.push(moves.find(m=>m.axis!==word.at(-1)?.axis));
  return word;
}
export const armInk=(state,id,side)=>paint[stickers[state[bySticker.get(3*id+side)]].ink];
export const hubInk=(state,id,wall)=>{
  const mark=state[offset+id-ARM_COUNT]-offset;
  return paint[wall?wallPaint[mark%3]:hubPaint[Number(mark>=6)][mark%3]];
};
