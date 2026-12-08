import {add,cross,sub,dot,scale} from '../shape-mods/geometry.mjs';
export {add,cross,sub,dot,scale};
export const unit=p=>scale(p,1/Math.hypot(...p));
export const center=points=>scale(points.reduce(add,[0,0,0]),1/points.length);
export const rotate=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));

import { faceCoordinates } from '../cube.mjs';
const eps=1e-8;
const integer=v=>v.map(BigInt);
const gcd=(a,b)=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b)[a,b]=[b,a%b];return a;};
const tag=(v,d)=>{
 const g=v.reduce(gcd,d);
 return {v:v.map(x=>x/g),d:d/g};
};
const oppositeTag=({v,d})=>({v:v.map(x=>-x),d:-d});
export const J=Math.acos(1/3), edgeDepth=13/10, extraDepth=13/15;
const pos=[], corn=[];
for(let i=0;i<3;i++)for(const a of [-1,1])for(const b of [-1,1]){
 const v=[a,b,0];pos.push(v.slice(i).concat(v.slice(0,i)));
}
for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])corn.push([a,b,c]);
export const capRaw=[...pos,...corn];
export const normals=capRaw.map(unit);
export const depths=capRaw.map(v=>edgeDepth/Math.hypot(...v));
export const shell=faceCoordinates.flatMap(({normal:n,col,row},color)=>{
 const corner=(u,v)=>add(n,add(scale(col,u),scale(row,v)));
 const rim=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>corner(u,v));
 const top=scale(n,edgeDepth);
 return rim.map((p,i)=>{
   const points=[p,rim[(i+1)%4],top];
   let normal=unit(cross(sub(points[1],p),sub(top,p)));
   if(dot(normal,n)<0)normal=scale(normal,-1);
   const q=points.map(p=>p.map(x=>Math.round(x*30))),v=cross(sub(q[1],q[0]),sub(q[2],q[0]));
   return {points,normal,color,tag:tag(integer(v),BigInt(dot(v,q[0])))};
 });
});
const key=(p,t=1e7)=>p.map(x=>Math.round(x*t)).join('/');
const unique=points=>[...new Map(points.map(p=>[key(p),p])).values()];
function clip(mesh,normal,off,sourceTag) {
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
  half[0].push({points:rim,normal,color:null,tag:sourceTag});
  half[1].push({points:rim.toReversed(),normal:scale(normal,-1),color:null,tag:oppositeTag(sourceTag)});
  return half;
}
export const plates=normals.map((normal,i)=>({normal,depth:depths[i],raw:capRaw[i],d:[13,10],tag:tag(integer(capRaw[i]),39n)}));
const cutParts=(cells,p)=>cells.flatMap(cell=>{
 const g=cell.faces.flatMap(f=>f.points.map(v=>dot(v,p.normal)-p.depth));
 const high=g.some(x=>x>eps),low=g.some(x=>x< -eps);
 if(!high||!low)return [cell];
 return clip(cell.faces,p.normal,p.depth,p.tag).map((faces,i)=>({faces,rules:[...cell.rules,[p,i?1:-1]]}));
});
let cells=[{faces:shell,rules:[]}];
for(const p of plates)cells=cutParts(cells,p);
export const solidCount=cells.length;
// The reference removes both sectors flanking each cubical edge. Its
// test point lies well beyond that pair's edge plane, one side or the
// other of the endpoint-corner planes.
const probes=[];
const y=1-edgeDepth*Math.sqrt(3/2);
for(let i=0;i<3;i++)for(const a of [-1,1])for(const b of [-1,1])for(const c of [-y,y]){
 const q=[a,b,c];probes.push(q.slice(i).concat(q.slice(0,i)));
}
const contains=(part,p)=>part.rules.every(([h,s])=>s*(dot(p,h.normal)-h.depth)>-eps);
cells=cells.filter(p=>!probes.some(q=>contains(p,q)));
export const removedCount=solidCount-cells.length;
// The six face-tip core portions are cropped on the transverse axes.
export const trims=faceCoordinates.map(({normal})=>({normal,depth:extraDepth,raw:normal,d:[13,15],tag:tag(integer(normal),26n)}));
const centerAt=p=>faceCoordinates.findIndex(({normal})=>contains(p,scale(normal,edgeDepth-1e-5)));
const start=cells.map(({faces,rules},index)=>{
 const f=centerAt({rules});
 if(f>=0){
   const selected=trims.filter(p=>Math.abs(dot(p.normal,faceCoordinates[f].normal))<.1);
   for(const p of selected){
     const v=faces.flatMap(g=>g.points.map(x=>dot(x,p.normal)-p.depth));
     if(v.some(h=>h>eps)&&v.some(h=>h< -eps))faces=clip(faces,p.normal,p.depth,p.tag)[0];
   }
 }
 const vertices=unique(faces.flatMap(f=>f.points));
 return {carrier:index,faces,vertices,center:center(vertices)};
});

const archived=[[0,1,1],[1,0,1],[0,-1,1],[-1,0,1],[-1,1,0],[1,1,0]];
const recipes=[[0,5,1,-1],[3,4,1,-1],[2,5,1,1],[1,4,1,1],[4,0,1,-1],[3,2,1,-1],[5,0,-1,1],[1,2,-1,1],[2,3,-1,1],[4,1,1,1],[0,3,1,-1],[5,1,1,-1]];
const cap=(id,side)=>normals.findIndex(v=>dot(v,unit(scale(archived[id],side)))>.9999);
const transformFaces=(faces,axis,angle)=>{
 const n=normals[axis],v=integer(capRaw[axis]),s=angle>0?2n:-2n;
 return faces.map(f=>{
   const vdot=f.tag.v.reduce((a,x,i)=>a+x*v[i],0n),a=cross(v,f.tag.v),u=f.tag.v.map((x,i)=>x+v[i]*vdot+s*a[i]);
   return {...f,normal:rotate(f.normal,n,angle),points:f.points.map(p=>rotate(p,n,angle)),tag:tag(u,3n*f.tag.d)};
 });
};
function jiggle(part,axis,d,history){
 const h=depths[axis],n=normals[axis],g=part.faces.flatMap(f=>f.points.map(v=>dot(v,n)-h));
 if(g.every(v=>v<eps))return part;
 if(g.some(v=>v< -eps))return null;
 return {...part,faces:transformFaces(part.faces,axis,d*J),moves:[...part.moves,[axis,d*J]]};
}
function recipe(seed,[ax,bx,da,db],swap){
 const i=[cap(ax,1),cap(ax,-1)],j=[cap(bx,1),cap(bx,-1)];
 const seq=[[i[1],-da*swap],[i[0],da*swap],[j[1],-db*swap],[j[0],db*swap]];
 let p=seed.map(a=>({...a,moves:[]}));
 for(const [axis,d] of seq){
   p=p.map(x=>jiggle(x,axis,d));
   if(p.some(x=>!x))return null;
 }
 for(const x of i){
   p=p.flatMap(r=>{
     const h=depths[x],n=normals[x],g=r.faces.flatMap(f=>f.points.map(v=>dot(v,n)-h));
     return g.some(t=>t>eps)&&g.some(t=>t< -eps)?clip(r.faces,n,h,plates[x].tag).map(f=>({...r,faces:f})):[r];
   });
 }
 return p.map(({moves,faces,carrier})=>{
   faces=moves.slice().reverse().reduce((q,[axis,a])=>transformFaces(q,axis,-a),faces);
   const vertices=unique(faces.flatMap(f=>f.points));
   return {carrier,faces,vertices,center:center(vertices)};
 });
}
let rebuilt=start;
for(const r of recipes){
 const next=recipe(rebuilt,r,1);
 if(!next)throw Error('Reference Flower Copter Plus cuts are inconsistent.');
 rebuilt=next;
}
export const carrierCount=start.length;
export const carrierOf=rebuilt.map(p=>p.carrier);
export const pieces=rebuilt;
export const extraPieces=rebuilt.length-start.length;
