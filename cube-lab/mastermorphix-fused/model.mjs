import {average,cross,describe,dot,eps,key,scale,split,sub} from '../hexashift/solid.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';
import {axes as diagonal,corners} from '../circle-master-pyraminx/model.mjs';
export const axes=[[1,0,0],[0,-1,0],[0,0,1]],depth=.1,anchor=[1,-1,1];
const faces=corners.map((_,i)=>{
 const points=corners.filter((_,j)=>j!==i),normal=scale(diagonal[i],-1);
 if(dot(normal,cross(sub(points[1],points[0]),sub(points[2],points[0])))<0)points.reverse();
 return {points,normal,color:i};
});
const cuts=(parts,d)=>axes.reduce((ps,n)=>ps.flatMap(body=>split(body,n,d)),parts);
const first=cuts([describe(faces)],-depth);
export const pieces=first.flatMap(p=>axes.every(n=>p.vertices.every(v=>dot(v,n)>=-depth-eps))?[p]:cuts([p],depth))
 .map((p,id)=>({...p,id,center:average(p.vertices),anchor:axes.every(n=>p.vertices.every(v=>dot(v,n)>=-depth-eps))}));
if(pieces.filter(p=>p.anchor).length!==1)throw Error('Expected a single fused corner.');
export const moves=axes.flatMap((n,axis)=>[0,1].flatMap(layer=>[1,-1].map((steps,j)=>({
 n,axis,layer,steps,angle:steps*Math.PI/2,follows:layer===1,
 label:'XYZ'[axis]+(layer===1?' fused':' outer')+(steps===1?'':"′"),
 inverse:axis*4+layer*2+(j^1),
}))));
const frames=[[1,0,0,0]],ids=new Map([[key(frames[0]),0]]);
for(const q of frames)for(const {n,angle} of moves){
 const p=product(qangle(n,angle),q),id=key(p);
 if(!ids.has(id)){ids.set(id,frames.length);frames.push(p);}
}
if(frames.length!==24)throw Error('Expected 24 cubic orientations.');
const multiply=frames.map(a=>frames.map(b=>ids.get(key(product(a,b)))));
const rotations=moves.map(m=>ids.get(key(qangle(m.n,m.angle))));
export const poseVector=(v,o)=>transform(v,frames[o]);
export const worldVector=(s,v,o=0)=>poseVector(v,multiply[s[pieces.length]][o]);
function address(p,o){
 if(p.anchor)return 'fused';
 return axes.map(n=>{
  const coords=p.vertices.map(v=>dot(poseVector(v,o),n)),lo=Math.min(...coords),hi=Math.max(...coords);
  if([-depth,depth].some(d=>lo<d-eps&&hi>d+eps))throw Error('An unfused piece crosses a 3×3 slot plane.');
  return Number(lo>=-depth-eps)+Number(lo>=depth-eps);
 }).join('');
}
export const signatures=pieces.map(p=>frames.map((_,o)=>address(p,o)));
const kinds=[],base=[],alignment=[];
for(const signs of signatures){
 let k=kinds.findIndex(k=>k.includes(signs[0]));
 if(k<0){k=kinds.length;kinds.push(signs);}
 const phase=kinds[k].indexOf(signs[0]);
 base.push(k*24+phase);alignment.push(frames.map((_,o)=>k*24+multiply[o][phase]));
}
export const pointers=s=>base.map((_,i)=>alignment[i][s[i]]);
export const home=()=>pieces.map(()=>0).concat(0);
export const solved=s=>s.slice(0,-1).every(o=>o===0);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length+1&&s.every(q=>Number.isInteger(q)&&q>=0&&q<24)&&
  pieces.every((p,i)=>!p.anchor||s[i]===0)&&new Set(s.slice(0,-1).map((q,i)=>signatures[i][q])).size===pieces.length;
const outer=(s,m)=>s!=='fused'&&s[m.axis]==='0';
export function moving(s,i){
 const m=moves[i];if(!m)return null;
 return pieces.map((_,j)=>outer(signatures[j][s[j]],m)!==m.follows);
}
export const canTurn=(s,i)=>Boolean(moving(s,i)?.some(Boolean));
export const legal=s=>moves.flatMap((_,i)=>canTurn(s,i)?[i]:[]);
function next(o,m,i,isOuter){
 return isOuter?multiply[rotations[m.follows?m.inverse:i]][o]:o;
}
export function turn(s,i){
 const m=moves[i];if(!m)return null;
 const frame=s[pieces.length];
 return pieces.map((_,j)=>next(s[j],m,i,outer(signatures[j][s[j]],m)))
  .concat(m.follows?multiply[frame][rotations[i]]:frame);
}
const maps=moves.map((m,i)=>Uint16Array.from({length:kinds.length*24},(_,entry)=>{
 const group=Math.floor(entry/24),o=entry%24;
 return group*24+next(o,m,i,outer(kinds[group][o],m));
}));
for(const [i,map] of maps.entries())if(new Set(map).size!==map.length||map.some((v,j)=>maps[moves[i].inverse][v]!==j))throw Error('An archived quarter-turn did not permute the cells.');
export const algebra={maps,base,kinds};
