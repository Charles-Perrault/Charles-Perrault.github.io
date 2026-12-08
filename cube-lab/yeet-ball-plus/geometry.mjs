import {add,average,cross,dot,eps,scale,sub,unique,unit} from '../hexashift/solid.mjs';
export const D1=.333526099730881,D2=.81;
export const cart=[[1,0,0],[0,1,0],[0,0,1]];
const diagonals=[[-1,-1,-1],[1,1,-1],[1,-1,1],[-1,1,1]].map(unit);
export const axes=[...diagonals.map((n,i)=>({n,kind:'diagonal',d:D1,i,planes:[D1]})),...cart.map((n,i)=>({n,kind:'cartesian',d:D2,i,planes:[-D2,D2]}))];
function clip(p,n,d,side){
 const result=[];
 for(const [i,a] of p.entries()){
  const b=p[(i+1)%p.length],x=side*(dot(a,n)-d),y=side*(dot(b,n)-d);
  if(x>=-eps)result.push(a);
  if(x>eps&&y< -eps||y>eps&&x< -eps)result.push(add(a,scale(sub(b,a),x/(x-y))));
 }
 return result;
}
const area=p=>Math.hypot(...p.reduce((u,x,i)=>add(u,cross(x,p[(i+1)%p.length])),[0,0,0]));
const shell=new Map();
const rows=14;
for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
 const color=axis*2+Number(side===1);
 const point=(i,j)=>{
  const p=[0,0,0];p[axis]=side;p[(axis+1)%3]=2*i/rows-1;p[(axis+2)%3]=2*j/rows-1;
  return unit(p);
 };
 for(let i=0;i<rows;i++)for(let j=0;j<rows;j++){
  const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
  for(const triangle of [[a,b,c],[a,c,d]]){
   const cells=axes.reduce((ps,{n,planes})=>ps.flatMap(({points,key})=>{
    const caps=planes.length===1?[clip(points,n,planes[0],-1),clip(points,n,planes[0],1)]:[
      clip(points,n,planes[0],-1),
      clip(clip(points,n,planes[0],1),n,planes[1],-1),
      clip(points,n,planes[1],1),
    ];
    return caps.flatMap((p,j)=>p.length>=3&&area(p)>1e-12?[{points:p,key:key+j}]:[]);
   }),[{points:triangle,key:''}]);
   for(const {points,key:k} of cells){
    const faces=shell.get(k)??[];faces.push({points,color,normal:unit(average(points))});shell.set(k,faces);
   }
  }
 }
}
// A unit-radius projection leaves microscopic tangent gaps at the four
// unturned tetrahedral vertices. The archive's slightly faceted sphere
// uses D1 through those vertices and has no painted stationary shell cell.
shell.delete('0000111');
export const pieces=[...shell].toSorted(([a],[b])=>a.localeCompare(b)).map(([cell,faces],id)=>{
 const vertices=unique(faces.flatMap(f=>f.points));
 const center=average(vertices);
 return {id,cell,faces,vertices,center};
});
