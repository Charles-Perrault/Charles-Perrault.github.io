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
export const J=Math.acos(1/3), edgeDepth=1/3;
const pos=[];
for(let i=0;i<3;i++)for(const a of [-1,1])for(const b of [-1,1]){
 const v=[a,b,0];pos.push(v.slice(i).concat(v.slice(0,i)));
}
export const capRaw=[[0,-1,-1],[0,1,-1],[-1,0,-1],[1,0,-1]];
export const normals=capRaw.map(unit);
export const depths=capRaw.map(v=>edgeDepth/Math.hypot(...v));
export const shell=faceCoordinates.map(({normal:n,col,row},color)=>{
 const corner=(u,v)=>add(n,add(scale(col,u),scale(row,v)));
 const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>corner(u,v));
 return {points,normal:n,color,tag:tag(integer(n),30n)};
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
export const plates=pos.map(raw=>({raw,normal:unit(raw),depth:edgeDepth/Math.hypot(...raw),tag:tag(integer(raw),10n)}));
const cutParts=(cells,p)=>cells.flatMap(cell=>{
 const g=cell.faces.flatMap(f=>f.points.map(v=>dot(v,p.normal)-p.depth));
 const high=g.some(x=>x>eps),low=g.some(x=>x< -eps);
 if(!high||!low)return [cell];
 return clip(cell.faces,p.normal,p.depth,p.tag).map((faces,i)=>({faces,rules:[...cell.rules,[p,i?1:-1]]}));
});

let cells=[{faces:shell,rules:[]}];
for(const v of capRaw){
 const p=plates.find(q=>q.raw.every((x,i)=>x===v[i]));
 cells=cutParts(cells,p);
}
const hold=cells.find(p=>p.rules.every(([h,s])=>s*(dot([0,0,1],h.normal)-h.depth)>-eps));
if(!hold)throw Error('Missing fused top body.');
cells=cells.filter(p=>p!==hold);
for(const p of plates)cells=cutParts(cells,p);
cells.push(hold);
export const pieces=cells.filter(p=>p.faces.some(f=>f.color!==null)).map(({faces},index)=>{
 const vertices=unique(faces.flatMap(f=>f.points));
 return{index,faces,vertices,center:center(vertices)};
});
export const fusedIndex=pieces.length-1;
