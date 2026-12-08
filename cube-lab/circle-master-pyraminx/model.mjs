import {add,average,cross,describe,dot,eps,key,scale,split,sub,unit} from '../hexashift/solid.mjs';
import {product,qangle,transform} from '../hexashift/model.mjs';

// Units: half the length of an edge's coordinate difference, so corners are ±1.
export const corners=[[1,1,-1],[-1,-1,-1],[-1,1,1],[1,-1,1]];
export const axes=corners.map(unit),height=4/Math.sqrt(3),bottom=-1/Math.sqrt(3);
export const planes=Array.from({length:4},(_,j)=>bottom+height*j/4);
const faces=corners.map((_,color)=>{
  const points=corners.filter((_,j)=>j!==color),normal=scale(axes[color],-1);
  if(dot(cross(sub(points[1],points[0]),sub(points[2],points[0])),normal)<0)points.reverse();
  return {points,normal,color};
});
const core=axes.reduce((parts,n)=>planes.slice(1).reduce((parts,d)=>parts.flatMap(p=>split(p,n,d)),parts),[describe(faces)]);
function clip(poly,n,d,positive){
  const result=[],sign=positive?1:-1;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],t=sign*(dot(a,n)-d),u=sign*(dot(b,n)-d);
    if(t>=-eps)result.push(a);
    if((t>eps&&u< -eps)||(u>eps&&t< -eps))result.push(add(a,scale(sub(b,a),t/(t-u))));
  }
  return result;
}
const patchMesh=faces.flatMap(({normal,points,color})=>{
  const center=scale(average(points),1.0015),u=unit(sub(points[0],average(points))),v=cross(normal,u);
  const circle=Array.from({length:120},(_,i)=>{
    const a=i*Math.PI/60;
    return add(center,scale(add(scale(u,Math.cos(a)),scale(v,Math.sin(a))),.625));
  });
  const polygons=axes.reduce((ps,n)=>planes.reduce((ps,d)=>ps.flatMap(p=>[clip(p,n,d,true),clip(p,n,d,false)].filter(p=>p.length>=3)),ps),[circle]);
  return polygons.flatMap(points=>{
    // The archive hides cells in layer 1, then trims visible triangles in layer 3.
    const cell=axes.map(n=>planes.filter(d=>dot(average(points),n)>=d).length);
    if(!cell.includes(1)&&cell.includes(3))return [];
    return [{vertices:points,faces:[{points,normal,color,mark:cell.filter(k=>k===2).length===3}]}];
  });
});
export const pieces=[...core,...patchMesh].map((p,id)=>({...p,id,circle:id>=core.length,center:average(p.vertices)}));
export const moves=axes.flatMap((n,axis)=>[[0,2],[1],[3],[4]].flatMap((layers,group)=>[1,-1].map((steps,j)=>({
 n,axis,layers,steps,angle:steps*2*Math.PI/3,label:'ABCD'[axis]+[' Ring',' Base',' Middle',' Tip'][group]+(j?"′":''),
 inverse:axis*8+group*2+(j^1),
}))));
const frames=[[1,0,0,0]],ids=new Map([[key(frames[0]),0]]);
for(const q of frames)for(const {n,angle} of moves){
  const x=product(qangle(n,angle),q),k=key(x);
  if(!ids.has(k)){ids.set(k,frames.length);frames.push(x);}
}
if(frames.length!==12)throw Error('Expected 12 tetrahedral body rotations');
const multiply=frames.map(a=>frames.map(b=>ids.get(key(product(a,b)))));
const rotation=moves.map(m=>ids.get(key(qangle(m.n,m.angle))));
export const poseVector=(p,o)=>transform(p,frames[o]);
export function layer(piece,o,k){
  const coords=piece.vertices.map(p=>dot(poseVector(p,o),axes[k]));
  let i=0;
  for(const d of planes){
    if(coords.some(x=>x>d+eps)&&coords.some(x=>x<d-eps))throw Error('Solid or circle patch crosses an archived plane');
    if(!coords.some(x=>x<d-eps))i++;
  }
  return i;
}
export const signatures=pieces.map(p=>frames.map((_,o)=>axes.map((_,k)=>layer(p,o,k)).join('')));
const kinds=[],base=[],alignment=[];
for(const [i,signs] of signatures.entries()){
  const circle=pieces[i].circle;
  let kind=kinds.findIndex(x=>x.circle===circle&&x.signs.includes(signs[0]));
  if(kind<0){kind=kinds.length;kinds.push({circle,signs});}
  const phase=kinds[kind].signs.indexOf(signs[0]);
  base.push(kind*12+phase);
  alignment.push(frames.map((_,o)=>kind*12+multiply[o][phase]));
}
if(new Set(base).size!==pieces.length)throw Error('Two cells have the same cut address');
export const pointers=s=>s.map((q,i)=>alignment[i][q]);
const affected=(tags,m)=>m.layers.includes(Number(tags[m.axis]));
const maps=moves.map((m,i)=>Uint16Array.from({length:kinds.length*12},(_,p)=>{
  const kind=Math.floor(p/12),q=p%12;
  return affected(kinds[kind].signs[q],m)?kind*12+multiply[rotation[i]][q]:p;
}));
for(const [i,map] of maps.entries())if(new Set(map).size!==map.length||map.some((v,j)=>maps[moves[i].inverse][v]!==j))throw Error('Illegal oriented slot permutation');
export const algebra={maps,base,kinds};
export const home=()=>pieces.map(()=>0);
export const solved=s=>s.every(o=>o===0);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every(q=>Number.isInteger(q)&&q>=0&&q<12)&&
 new Set(s.map((q,i)=>Number(pieces[i].circle)+':'+signatures[i][q])).size===pieces.length;
export function moving(s,i){
  const m=moves[i];return m?s.map((o,j)=>affected(signatures[j][o],m)):null;
}
export const canTurn=(s,i)=>Boolean(moving(s,i)?.some(Boolean));
export const legal=s=>moves.flatMap((_,i)=>canTurn(s,i)?[i]:[]);
export function turn(s,i){
  const f=moving(s,i);if(!f?.some(Boolean))return null;
  return s.map((o,j)=>f[j]?multiply[rotation[i]][o]:o);
}
