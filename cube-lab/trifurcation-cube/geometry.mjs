import {add,cross,sub,dot,scale} from '../shape-mods/geometry.mjs';
export {add,cross,sub,dot,scale};
export const unit=p=>scale(p,1/Math.hypot(...p));
export const center=points=>scale(points.reduce(add,[0,0,0]),1/points.length);
export const rotate=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));

import { faceCoordinates } from '../cube.mjs';
export const c=Math.SQRT2-1, depth=1.33345;
export const A1=Math.acos((-1+2*Math.SQRT2)/4), A2=(2*Math.PI-A1)/2;
const eps=1e-8;
export const normals=[];
for(let k=0;k<3;k++)for(const a of [-1,1])for(const b of [-1,1]){
 const p=[a,b,c];normals.push(unit(p.slice(k).concat(p.slice(0,k))));
}
normals.push(...normals.map(p=>scale(p,-1)));
export const shell=faceCoordinates.flatMap(({normal:n,col,row},color)=>{
 const form=(d,u,v)=>add(scale(n,d),add(scale(col,u),scale(row,v)));
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>form(1,u,v));
 const ridges=[[0,-.545],[.545,0],[0,.545],[-.545,0]].map(([u,v])=>form(1.410,u,v));
 const f=points=>{
   let normal=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
   if(dot(normal,n)<0)normal=scale(normal,-1);
   return {points,normal,color};
 };
 return [f(ridges), ...corners.flatMap((p,i)=>[
   f([p,ridges[i],corners[(i+1)%4]]), f([p,ridges[(i+3)%4],ridges[i]])
 ])];
});
const key=(p,t=1e7)=>p.map(x=>Math.round(x*t)).join('/');
const unique=points=>[...new Map(points.map(p=>[key(p),p])).values()];
function clip(mesh,normal,off) {
  const half=[[],[]], crossings=[];
  for(const face of mesh){
    const points=[[],[]];
    for(let i=0;i<face.points.length;i++){
      const a=face.points[i], b=face.points[(i+1)%face.points.length];
      const da=dot(a,normal)-off,db=dot(b,normal)-off;
      if(da>=-eps)points[1].push(a);
      if(da<=eps)points[0].push(a);
      if(da*db<0&&Math.min(Math.abs(da),Math.abs(db))>eps){
        const p=add(a,scale(sub(b,a),da/(da-db)));
        points[0].push(p);points[1].push(p);crossings.push(p);
      } else if(Math.abs(da)<=eps)crossings.push(a);
    }
    for(const r of [0,1])if(points[r].length>=3&&Math.hypot(...points[r].reduce((n,p,i)=>add(n,cross(p,points[r][(i+1)%points[r].length])),[0,0,0]))>eps)
      half[r].push({...face,points:points[r]});
  }
  const rim=unique(crossings),mid=center(rim),u=unit(sub(rim[0],mid)), v=cross(normal,u);
  const angle=p=>Math.atan2(dot(sub(p,mid),v),dot(sub(p,mid),u));
  rim.sort((a,b)=>angle(a)-angle(b));
  if(rim.length<3)throw Error('Nonvolumetric intersection on a dividing plane.');
  half[0].push({points:rim,normal,color:null});
  half[1].push({points:rim.toReversed(),normal:scale(normal,-1),color:null});
  return half;
}
// Subtracting each exact cut plane creates closed convex solids. No mesh
// sampling is needed for capture: a plane's extrema lie at solid vertices.
let cells=[{mask:0,faces:shell}];
for(const [axis,n] of normals.entries())cells=cells.flatMap(cell=>{
  const distances=cell.faces.flatMap(face=>face.points.map(p=>dot(p,n)-depth));
  const above=distances.some(x=>x>eps), below=distances.some(x=>x< -eps);
  if(!above)return cell;
  const bit=1<<axis;
  if(!below)return {...cell,mask:cell.mask|bit};
  return clip(cell.faces,n,depth).map((faces,i)=>({mask:cell.mask|(i?bit:0),faces}));
});

export const pieces=cells.map(({faces},index)=>{
  const vertices=unique(faces.flatMap(f=>f.points));
  return {index,faces,vertices,center:center(vertices)};
});
