import { faceCoordinates } from '../cube.mjs';
import { info,planes,scale,cross,dot,add,sub,center } from './geometry.mjs';
const unit=v=>scale(v,1/Math.hypot(...v));
const size=12, eps=1e-8;
const shell=faceCoordinates.flatMap(({normal:n,col,row},color)=>{
 const point=(x,y)=>unit(add(n,add(scale(col,2*x/size-1),scale(row,2*y/size-1))));
 return Array.from({length:size*size},(_,j)=>{
  const x=j%size,y=Math.floor(j/size),a=point(x,y),b=point(x+1,y),c=point(x+1,y+1),d=point(x,y+1);
  return [[a,b,c],[a,c,d]].map(points=>{
    let normal=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
    if(dot(normal,points[0])<0)normal=scale(normal,-1);
    return {points,normal,color};
  });
 }).flat();
});
const key=p=>p.map(x=>Math.round(x*1e8)).join(',');
function clip(mesh,p){
 const hit=[],faces=[];
 for(const f of mesh){
   const pts=[];
   for(let i=0;i<f.points.length;i++){
     const a=f.points[i],b=f.points[(i+1)%f.points.length],u=dot(a,p.n)-p.d,v=dot(b,p.n)-p.d;
     if(u<=eps)pts.push(a);
     if(Math.abs(u)<=eps)hit.push(a);
     if(u*v< -eps*eps){const q=add(a,scale(sub(b,a),u/(u-v)));pts.push(q);hit.push(q);}
   }
   if(pts.length>=3)faces.push({...f,points:pts});
 }
 const points=[...new Map(hit.map(a=>[key(a),a])).values()];
 if(points.length>=3){
   const origin=center(points),n=unit(p.n),u=unit(sub(points[0],origin)),v=cross(n,u);
   const angle=a=>Math.atan2(dot(sub(a,origin),v),dot(sub(a,origin),u));
   points.sort((a,b)=>angle(a)-angle(b));
   faces.push({points,normal:n,color:null});
 }
 return faces;
}
export const pieces=info.map(({mask})=>{
 const bounds=planes.map((q,i)=>mask&(1<<i)?{n:scale(q.n,-1),d:-q.d}:q);
 const faces=bounds.reduce(clip,shell);
 const flat=faces.flatMap(f=>f.points),mid=center(flat);
 if(!flat.length)throw new Error('Rendering mesh missed a spherical piece.');
 return {faces,center:mid};
});
