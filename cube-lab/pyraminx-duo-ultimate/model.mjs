// Exact central 120° tetrahedral cuts, with separately observable paint
// sectors on the moving centers. Six identical edge fillers have no paint.
import {add,sub,scale,dot,cross,polyhedron} from '../shape-mods/geometry.mjs';
const radius=1.32, ring=radius*Math.sqrt(8)/3, base=-radius/3, list=[0,1,2,3];
export const corners=[
  [0,radius,0],[ring*Math.sqrt(3)/2,base,ring/2],
  [-ring*Math.sqrt(3)/2,base,ring/2],[0,base,-ring],
];
export const axes=corners.map(v=>scale(v,1/radius));
const eps=1e-9,gap=.018;
const faces=axes.map((n,i)=>({normal:scale(n,-1),offset:radius/3,color:i+1}));
const pop=m=>list.reduce((n,i)=>n+Number(Boolean(m&(1<<i))),0);
const members=m=>list.filter(i=>m&(1<<i));
const cuts=mask=>axes.map((n,i)=>({normal:scale(n,mask&(1<<i)?-1:1),offset:0}));
const mean=v=>scale(v.reduce(add,[0,0,0]),1/v.length);
export const parts=Array.from({length:14},(_,i)=>{
  const mask=i+1,shape=polyhedron([...faces,...cuts(mask)]);
  if(!shape.length)throw Error('Missing tetrahedron cut region.');
  return {mask,kind:pop(mask),faces:shape.map(f=>({...f,anchor:mean(f.points)}))};
});
const positive=v=>list.reduce((m,i)=>m|(dot(v,axes[i])>0?1<<i:0),0);
function clip(poly,n,d){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length], da=dot(a,n)-d, db=dot(b,n)-d;
    if(da<=eps)out.push(a);
    if((da>eps&&db< -eps)||(da< -eps&&db>eps))out.push(add(a,scale(sub(b,a),da/(da-db))));
  }
  return out.filter((p,i)=>out.findIndex(q=>Math.hypot(...sub(p,q))<eps)===i);
}
const triple=(a,b)=>scale(add(a,b),.5), tileKey=(mask,f,j,k)=>[mask,f,j,k].join(',');
export const tiles=[];
for(const f of list){
  const face=list.filter(i=>i!==f), centroid=mean(face.map(i=>corners[i]));
  for(const j of face)for(const k of face){
    if(j===k)continue;
    const sector=[corners[j],triple(corners[j],corners[k]),centroid];
    for(const mask of [1<<j,15^(1<<f)]){
      const v=cuts(mask).reduce((p,{normal})=>clip(p,normal,-gap),sector);
      if(v.length<3||positive(mean(v))!==mask)throw Error('Missing Pyraminx Duo paint sector.');
      tiles.push({mask,f,j,k,v,normal:faces[f].normal,anchor:mean(v)});
    }
  }
}
const slots=new Map(tiles.map(({mask,f,j,k},i)=>[tileKey(mask,f,j,k),i]));
export const palette=['#4286ef','#3dbb72','#e94d55','#f5d747'];
// Ultimate identifies each face fan by its missing base vertex. II uses
// one color per physical tip and reuses those colors round the centers.
// III uses distinct tip/center markings with a different face paint grid.
const ii=[3,1,0,2];
const iii=[[-1,2,1,0],[2,-1,0,3],[3,1,-1,2],[1,0,3,-1]];
export const variantNames={ultimate:'Pyraminx Duo Ultimate',ii:'Pyraminx Duo II',iii:'Pyraminx Duo III'};
const homes=new Map();
function home(variant){
  if(variant!=='classic'&&!Object.hasOwn(variantNames,variant))throw RangeError('Unknown Pyraminx Duo paint mode.');
  if(!homes.has(variant))homes.set(variant,Uint8Array.from(tiles,({f,j,k})=>variant==='classic'?f:variant==='ii'?ii[j]:variant==='iii'?iii[f][j]:list.find(i=>i!==f&&i!==j&&i!==k)));
  return homes.get(variant);
}
export const createState=(variant='ultimate')=>home(variant).slice();
const rawMoves=list.flatMap(axis=>[-1,1].map(direction=>({axis,direction})));
export const moves=rawMoves.map(m=>Object.freeze(m));
export const valid=m=>Number.isInteger(m?.axis)&&m.axis>=0&&m.axis<4&&[-1,1].includes(m.direction);
export const inverse=m=>({axis:m.axis,direction:-m.direction});
export const label=m=>['U','R','L','B'][m.axis]+(m.direction>0?'′':'');
export const angle=m=>m.direction*2*Math.PI/3;
export function rotate(v,n,a){return add(add(scale(v,Math.cos(a)),scale(cross(n,v),Math.sin(a))),scale(n,dot(n,v)*(1-Math.cos(a))));}
export const affected=(mask,axis)=>Boolean(mask&(1<<axis));
export const destinations=moves.map(m=>{
  const local=corners.map(p=>corners.findIndex(q=>Math.hypot(...sub(q,rotate(p,axes[m.axis],angle(m))))<eps));
  if(new Set(local).size!==4||local.includes(-1))throw Error('Invalid tetrahedron detent.');
  return Uint8Array.from(tiles,({mask,f,j,k},i)=>{
    if(!affected(mask,m.axis))return i;
    const to=members(mask).reduce((s,a)=>s|(1<<local[a]),0), slot=slots.get(tileKey(to,local[f],local[j],local[k]));
    if(slot===undefined)throw Error('Duo turn does not permute marked sectors.');
    return slot;
  });
});
export function turn(state,m){
  if(!valid(m))return null;
  const map=destinations[2*m.axis+Number(m.direction>0)],result=state.slice();
  map.forEach((dst,src)=>result[dst]=state[src]);return result;
}
export const stateKey=state=>String.fromCharCode(...state);
export function isSolved(state,variant='ultimate'){
  const goal=home(variant);return state.length===tiles.length&&state.every((c,i)=>c===goal[i]);
}
export function fromState(snapshot,variant='ultimate'){
  const goal=createState(variant);
  if(!(Array.isArray(snapshot)||ArrayBuffer.isView(snapshot))||snapshot.length!==tiles.length||
    !Array.from(snapshot).every(c=>Number.isInteger(c)&&c>=0&&c<4))throw RangeError('Invalid Pyraminx Duo sticker state.');
  const histogram=new Int8Array(4);
  for(let i=0;i<goal.length;i++){histogram[goal[i]]++;histogram[snapshot[i]]--;}
  if(histogram.some(n=>n))throw RangeError('Pyraminx Duo sticker color counts do not match this variant.');
  return Uint8Array.from(snapshot);
}
export function scramble(state,variant,length=20,random=Math.random){
  const word=[];
  for(let i=0;i<length;i++){
    const pool=moves.filter(m=>m.axis!==word.at(-1)?.axis);
    const m=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
    word.push(m);state=turn(state,m);
  }
  if(isSolved(state,variant))word.push(moves.find(m=>m.axis!==word.at(-1)?.axis));
  return word;
}
