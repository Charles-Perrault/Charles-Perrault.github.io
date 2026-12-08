import {average,cross,describe,dot,eps,key,rotate,scale,split,sub} from '../hexashift/solid.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';
import {axes as diagonal,corners} from '../circle-master-pyraminx/model.mjs';
const cart=[[1,0,0],[0,1,0],[0,0,1]];
const D=1/Math.sqrt(3);
export const axes=[...diagonal.map((n,i)=>({type:'diagonal',n,cuts:[-2*D,-D,0,D,2*D],i})),...cart.map((n,i)=>({type:'cart',n,cuts:[0],i}))];
const layers=axes.flatMap(({n,cuts,type,i},axis)=>Array.from({length:cuts.length+1},(_,layer)=>{
 const lo=cuts[layer-1]??-Infinity,hi=cuts[layer]??Infinity;
 return {n,type,axis,i,layer,lo,hi,angle:type==='cart'?Math.PI/2:2*Math.PI/3};
}));
// The hidden supports are cubes centered at signed permutations of these
// four positions. Their set stops middle diagonal slices without blocking 90°.
const coords=[-1,1],blockers=[];
for(const a of coords)for(const b of coords)for(const c of coords){
 const sign=[a,b,c];
 for(const distances of [[1/3,1/3,1/3],[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]]){
  const center=distances.map((d,i)=>d*sign[i]),v=[];
  for(const x of coords)for(const y of coords)for(const z of coords)v.push(center.map((p,i)=>p+[x,y,z][i]*.05));
  blockers.push({vertices:v,center});
 }
}
function hit(p,{n,lo,hi}){
 const d=p.vertices.map(v=>dot(v,n));
 const min=Math.min(...d),max=Math.max(...d);
 if((min<lo-eps&&max>lo+eps)||(min<hi-eps&&max>hi+eps))return -1;
 return min>=lo-eps&&max<=hi+eps?1:0;
}
const legalLayers=layers.filter(m=>!blockers.some(p=>hit(p,m)<0));
export const candidates=layers;
export const fixedBlockers=blockers;
export const moves=legalLayers.flatMap((m,i)=>[1,-1].map((steps,j)=>({...m,
 steps,angle:steps*m.angle,inverse:i*2+(j^1),label:(m.type==='cart'?'XYZ'[m.i]:'ABCD'[m.i])
   +(m.layer===0?'−':'+')+(steps<0?"′":'')
})));
for(const m of moves){
 const expected=blockers.map(p=>key(p.center)).sort();
 const got=blockers.map(p=>key(hit(p,m)===1?rotate(p.center,m.n,m.angle):p.center)).sort();
 if(got.some((x,i)=>x!==expected[i]))throw Error('An enabled turn changes the hidden blockers.');
}
const faces=corners.map((_,i)=>{
 const points=corners.filter((_,j)=>i!==j).slice(),n=scale(diagonal[i],-1);
 if(dot(n,cross(sub(points[1],points[0]),sub(points[2],points[0])))<0)points.reverse();
 return {points,normal:n,color:i};
});
// Clip the cosmetic 0.94W edge/corner bevels before making the unit cells.
const clipped=cart.reduce((base,n)=>[-1,1].reduce((b,s)=>split(b,scale(n,s),-.94).find(p=>dot(average(p.vertices),scale(n,s))>-.94),base),describe(faces));
const shell=axes.reduce((parts,{n,cuts})=>cuts.reduce((ps,d)=>ps.flatMap(p=>split(p,n,d)),parts),[clipped]);
export const pieces=shell.map((p,id)=>({...p,id,center:average(p.vertices)}));
const frames=[[1,0,0,0]],ids=new Map([[key(frames[0]),0]]);
for(const q of frames)for(const {n,angle} of moves){
 const x=product(qangle(n,angle),q),k=key(x);
 if(!ids.has(k)){ids.set(k,frames.length);frames.push(x);}
}
if(frames.length!==24)throw Error('Expected 24 octahedral orientations');
const multiply=frames.map(a=>frames.map(b=>ids.get(key(product(a,b)))));
const rotation=moves.map(m=>ids.get(key(qangle(m.n,m.angle))));
export const poseVector=(p,o)=>transform(p,frames[o]);
const tags=(p,o)=>axes.map(({n,cuts})=>{
 const projections=p.vertices.map(v=>dot(poseVector(v,o),n)),lo=Math.min(...projections),hi=Math.max(...projections);
 if(cuts.some(d=>lo<d-eps&&hi>d+eps))throw Error('Rotated shell cell crosses a preserved cut plane');
 return cuts.filter(d=>lo>=d-eps).length;
}).join('');
export const signatures=pieces.map(p=>frames.map((_,o)=>tags(p,o)));
const kinds=[],base=[],alignment=[];
for(const signs of signatures){
 let k=kinds.findIndex(x=>x.includes(signs[0]));
 if(k<0){k=kinds.length;kinds.push(signs);}
 const phase=kinds[k].indexOf(signs[0]);
 base.push(k*24+phase);
 alignment.push(frames.map((_,o)=>k*24+multiply[o][phase]));
}
if(new Set(base).size!==pieces.length)throw Error('Two solids have the same cut address.');
const affected=(s,m)=>Number(s[m.axis])===m.layer;
const maps=moves.map((m,i)=>Uint16Array.from({length:kinds.length*24},(_,p)=>{
 const k=Math.floor(p/24),o=p%24;
 return affected(kinds[k][o],m)?k*24+multiply[rotation[i]][o]:p;
}));
for(const [i,map] of maps.entries())if(new Set(map).size!==map.length||map.some((v,j)=>maps[moves[i].inverse][v]!==j))throw Error('Illegal shell move.');
export const algebra={maps,base,kinds};
export const pointers=s=>s.map((q,i)=>alignment[i][q]);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every(q=>Number.isInteger(q)&&q>=0&&q<24)&&
 new Set(s.map((q,i)=>signatures[i][q])).size===pieces.length;
export const home=()=>pieces.map(()=>0);
export const solved=s=>s.every(o=>o===0);
export const moving=(s,i)=>moves[i]?s.map((o,j)=>affected(signatures[j][o],moves[i])):null;
export const canTurn=(s,i)=>Boolean(moving(s,i)?.some(Boolean));
export const legal=s=>moves.flatMap((_,i)=>canTurn(s,i)?[i]:[]);
export function turn(s,i){
 const f=moving(s,i);if(!f?.some(Boolean))return null;
 return s.map((o,j)=>f[j]?multiply[rotation[i]][o]:o);
}
