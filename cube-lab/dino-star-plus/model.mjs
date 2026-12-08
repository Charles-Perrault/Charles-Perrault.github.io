// Four-color LimCube Dino Star Plus. The shallow diagonal cut includes
// one tip and its six split wings; a central cut divides four octants a side.
import {add,cross,dot,scale} from '../shape-mods/geometry.mjs';
const unit=v=>scale(v,1/Math.hypot(...v));
const coord=[[1,0,0],[0,1,0],[0,0,1]], signs=[-1,1];
export const octants=signs.flatMap(x=>signs.flatMap(y=>signs.map(z=>[x,y,z])));
const octantIndex=([x,y,z])=>4*Number(x>0)+2*Number(y>0)+Number(z>0);
const oppositeCoord=(s,j)=>s.map((v,k)=>k===j?-v:v);
export const diagonalDepth=.843;
export const axes=[
  ...coord.flatMap((v,j)=>signs.map((s,i)=>({n:scale(v,s),d:0,step:Math.PI/2,label:['L','R','D','U','B','F'][2*j+i]}))),
  ...octants.map(p=>({n:unit(p),d:diagonalDepth,step:2*Math.PI/3,
    label:[p[1]>0?'U':'D',p[0]>0?'R':'L',p[2]>0?'F':'B'].join('')})),
];
export const rotate=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));
const tetraPalette=new Map([['-1,-1,1',0],['-1,1,-1',1],['1,-1,-1',2],['1,1,1',3]]);
const localColor=(s,j)=>{
  const n=oppositeCoord(s,j);
  if(s[0]*s[1]*s[2]===-1)return tetraPalette.get(n.join(','));
  const c=tetraPalette.get([-n[0],n[2],n[1]].join(','));
  return c===2?3:c===3?2:c;
};
const index=(o,wing,j)=>6*o+3*Number(wing)+j;
export const stickers=octants.flatMap((s,o)=>[false,true].flatMap(wing=>coord.map((_,j)=>({
  o,j,wing,color:localColor(s,j),id:index(o,wing,j),
}))));
export const palette=['#f34b50','#f9d942','#36ba74','#3983f4'];
export const moves=axes.flatMap((axis,i)=>signs.map(direction=>Object.freeze({axis:i,direction})));
export const validMove=m=>axes[m?.axis]&&Number.isInteger(m.axis)&&signs.includes(m?.direction);
export const inverse=({axis,direction})=>({axis,direction:-direction});
export const moveAngle=({axis,direction})=>axes[axis].step*direction;
export const label=({axis,direction})=>axes[axis].label+(direction>0?'′':'');
export function affected({o,j,wing},axis){
  const s=octants[o];
  if(axis<6)return dot(s,axes[axis].n)>0;
  const cap=axis-6;
  return cap===o||Boolean(wing&&cap===octantIndex(oppositeCoord(s,j)));
}
const I=coord;
const mapOf=(m,axis)=>Uint8Array.from(stickers,({o,j,wing,id})=>{
  if(axis!==undefined&&!affected(stickers[id],axis))return id;
  const q=octants[o],to=m[0].map((_,k)=>q.reduce((v,x,l)=>v+x*m[l][k],0));
  return index(octantIndex(to),wing,m[j].findIndex(Boolean));
});
const detent=(axis,angle)=>I.map(p=>rotate(p,axis,angle).map(Math.round));
export const destinations=moves.map(move=>mapOf(detent(axes[move.axis].n,moveAngle(move)),move.axis));
const moveIndex=({axis,direction})=>axis*2+Number(direction>0);
export const createState=()=>Uint8Array.from(stickers,(_,i)=>i);
export function turn(state,move){
  if(!validMove(move))return null;
  const next=new Uint8Array(stickers.length),map=destinations[moveIndex(move)];
  map.forEach((dst,src)=>next[dst]=state[src]);
  return next;
}
export const isCanonical=state=>state.length===stickers.length&&state.every((v,i)=>v===i);
export const colors=state=>Array.from(state,v=>stickers[v]?.color).join('');
const globalGoals=new Set();
const frontier=[I],seen=new Set();
for(const m of frontier){
  const key=String(m);
  if(seen.has(key))continue;
  seen.add(key);
  const goal=createState(),map=mapOf(m);
  map.forEach((dst,src)=>goal[dst]=src);
  globalGoals.add(colors(goal));
  for(const a of coord)frontier.push(m.map(v=>rotate(v,a,Math.PI/2).map(Math.round)));
}
export const isSolved=state=>state.length===stickers.length&&globalGoals.has(colors(state));
export function fromState(data){
  if(!(Array.isArray(data)||ArrayBuffer.isView(data))||data.length!==stickers.length||
    !Array.from(data).every(i=>Number.isInteger(i)&&i>=0&&i<stickers.length)||new Set(data).size!==stickers.length){
    throw RangeError('Invalid Dino Star Plus sticker state.');
  }
  for(const [id,{o,wing}] of stickers.entries()){
    const p=stickers[data[id]];
    if(p.wing!==wing||(!wing&&p.o!==stickers[data[6*o]].o))throw RangeError('A Dino Star Plus piece was split or put in the wrong kind of slot.');
  }
  return Uint8Array.from(data);
}
export function scramble(state,length=30,random=Math.random){
  const word=[];
  for(let i=0;i<length;i++){
    const legal=moves.filter(m=>m.axis!==word.at(-1)?.axis);
    const move=legal[Math.min(legal.length-1,Math.floor(random()*legal.length))];
    word.push(move);state=turn(state,move);
  }
  return word;
}
