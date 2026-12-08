import {dot,eps,key} from '../hexashift/solid.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';
import {axes,pieces} from './geometry.mjs';
export {axes,pieces};
export const moves=[];
for(const {n,kind,d,i} of axes){
 const axis=axes.findIndex(a=>a.n===n);
 for(const end of kind==='diagonal'?[1]:[-1,1]){
  const start=moves.length;
  for(const steps of [1,-1])moves.push({
   n,d,kind,axis,end,steps,angle:steps*(kind==='cartesian'?Math.PI:2*Math.PI/3),
   inverse:start+(steps===1?1:0),label:(kind==='cartesian'?'XYZ'[i]+(end<0?'−':'+'):'ABCD'[i])+(steps===1?'':"′"),
  });
 }
}
const frames=[[1,0,0,0]],ids=new Map([[key(frames[0]),0]]);
for(const q of frames)for(const {n,angle} of moves){
 const p=product(qangle(n,angle),q),id=key(p);
 if(!ids.has(id)){ids.set(id,frames.length);frames.push(p);}
}
if(frames.length!==12)throw Error('Expected 12 tetrahedral frames.');
const multiply=frames.map(a=>frames.map(b=>ids.get(key(product(a,b)))));
const rotations=moves.map(m=>ids.get(key(product(qangle(m.n,m.angle),frames[0]))));
export const poseVector=(p,o)=>transform(p,frames[o]);
function code(p,o){
 const vertices=p.vertices.map(v=>poseVector(v,o));
 return axes.map(({n,planes})=>{
  let lo=Infinity,hi=-Infinity;
  for(const v of vertices){const x=dot(n,v);lo=Math.min(x,lo);hi=Math.max(x,hi);}
  if(planes.some(q=>lo<q-eps&&hi>q+eps))throw Error('A rotated sphere fragment crosses a unit cut');
  return planes.filter(q=>lo>=q-eps).length;
 }).join('');
}
export const signatures=pieces.map(p=>frames.map((_,o)=>code(p,o)));
for(const [i,p] of pieces.entries())if(signatures[i][0]!==p.cell)throw Error('Shell clipping and spherical slots differ.');
const kinds=[],base=[],alignment=[];
for(const signs of signatures){
 let k=kinds.findIndex(x=>x.includes(signs[0]));
 if(k<0){k=kinds.length;kinds.push(signs);}
 const phase=kinds[k].indexOf(signs[0]);
 base.push(k*12+phase);alignment.push(frames.map((_,o)=>k*12+multiply[o][phase]));
}
if(new Set(base).size!==pieces.length)throw Error('Duplicate home spherical slot');
const affected=(s,m)=>Number(s[m.axis])===(m.kind==='diagonal'?1:m.end+1);
const maps=moves.map((m,i)=>Uint16Array.from({length:kinds.length*12},(_,p)=>{
 const k=Math.floor(p/12),o=p%12;
 return affected(kinds[k][o],m)?k*12+multiply[rotations[i]][o]:p;
}));
for(const [i,map] of maps.entries())if(new Set(map).size!==map.length||map.some((v,j)=>maps[moves[i].inverse][v]!==j))throw Error('A spherical cap is not a permutation');
export const algebra={maps,base,kinds};
export const pointers=s=>s.map((q,i)=>alignment[i][q]);
export const home=()=>pieces.map(()=>0);
export const solved=s=>s.every(o=>o===0);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every(o=>Number.isInteger(o)&&o>=0&&o<12)&&
 new Set(s.map((o,i)=>signatures[i][o])).size===pieces.length;
export const moving=(s,i)=>moves[i]?s.map((o,j)=>affected(signatures[j][o],moves[i])):null;
export const canTurn=(s,i)=>Boolean(moving(s,i)?.some(Boolean));
export const legal=s=>moves.flatMap((_,i)=>canTurn(s,i)?[i]:[]);
export function turn(s,i){
 const f=moving(s,i);if(!f?.some(Boolean))return null;
 return s.map((o,j)=>f[j]?multiply[rotations[i]][o]:o);
}
