import {average,cross,describe,dot,eps,key,scale,split,sub,unit} from '../hexashift/solid.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';
export {transform};
const corners=[[1,-1,1],[-1,1,1],[1,1,-1],[-1,-1,-1]];
const phi=(Math.sqrt(5)-1)/2;
export const depth=Math.sqrt((5-2*Math.sqrt(5))/5);
export const axes=[];
for(const a of[-1,1])for(const b of[-1,1])axes.push(...[[phi*a,0,b],[b,phi*a,0],[0,b,phi*a]].map(unit));
const faces=corners.map((_,i)=>{
  const points=corners.filter((_,j)=>j!==i);
  let n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
  if(dot(n,average(points))<0){points.reverse();n=scale(n,-1);}
  return {points,normal:n,color:i};
});
export const pieces=axes.reduce((parts,n)=>parts.flatMap(p=>split(p,n,depth)),[describe(faces)])
  .map((p,id)=>({...p,id,center:average(p.vertices),visible:p.faces.some(f=>f.color!==null)}));
const step=2*Math.PI/5;
export const moves=axes.flatMap((n,axis)=>[1,-1,2,-2].map((steps,i)=>({n,axis,steps,angle:steps*step,label:`F${axis+1} ${steps*72}°`,
  inverse:axis*4+(i^1)})));
const root=[1,0,0,0],rows=[root],codes=new Map([[key(root),0]]);
for(const q of rows)for(const m of moves){
  const next=product(qangle(m.n,m.angle),q),k=key(next);
  if(!codes.has(k)){codes.set(k,rows.length);rows.push(next);}
}
if(rows.length!==60)throw Error('Expected the 60-element icosahedral rotation group.');
export const frames=rows;
const multiply=rows.map(a=>rows.map(b=>codes.get(key(product(a,b)))));
const rotation=moves.map(m=>codes.get(key(qangle(m.n,m.angle))));
export const poseVector=(p,o)=>transform(p,frames[o]);
const cutSign=(piece,o,k)=>{
  const d=piece.vertices.map(v=>dot(poseVector(v,o),axes[k])-depth);
  if(d.some(x=>x>eps)&&d.some(x=>x< -eps))throw Error('A rotated tetrahedral piece crosses an archived cut.');
  return Number(d.some(x=>x>eps));
};
export const signatures=pieces.map(p=>frames.map((_,o)=>axes.map((_,k)=>cutSign(p,o,k)).join('')));
export const home=()=>pieces.map(()=>0);
export const solved=s=>s.every(q=>q===0);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every(q=>Number.isInteger(q)&&q>=0&&q<60)&&
 new Set(s.map((q,i)=>signatures[i][q])).size===pieces.length;
export function moving(state,move){
  const m=moves[move];if(!m)return null;
  return state.map((o,i)=>Number(signatures[i][o][m.axis]));
}
export const legal=s=>moves.flatMap((_,i)=>moving(s,i).includes(1)?[i]:[]);
export const canTurn=(s,m)=>Boolean(moving(s,m)?.includes(1));
export function turn(state,move){
  const f=moving(state,move);
  if(!f?.includes(1))return null;
  return state.map((o,i)=>f[i]?multiply[rotation[move]][o]:o);
}

const kinds=[],base=[],alignment=[];
for(const signs of signatures){
  let kind=kinds.findIndex(cs=>cs.includes(signs[0]));
  if(kind<0){kind=kinds.length;kinds.push(signs);}
  const phase=kinds[kind].indexOf(signs[0]);
  base.push(kind*60+phase);alignment.push(frames.map((_,o)=>kind*60+multiply[o][phase]));
}
if(new Set(base).size!==pieces.length)throw Error('Duplicate home cut signatures.');
export const pointers=s=>s.map((q,i)=>alignment[i][q]);
const maps=moves.map((m,i)=>Uint16Array.from({length:kinds.length*60},(_,point)=>{
  const kind=Math.floor(point/60),phase=point%60;
  return kinds[kind][phase][m.axis]==='1'?kind*60+multiply[rotation[i]][phase]:point;
}));
for(const [i,map] of maps.entries()){
  if(new Set(map).size!==map.length||map.some((v,j)=>maps[moves[i].inverse][v]!==j))throw Error('The tetrahedral face move is not a permutation.');
}
export const algebra={maps,base,kinds};
