import {I,eps,dot,add,mul,cross,unit,apply,rotation,times} from '../curvy-copter-octahedron/geometry.mjs';
import {clip} from '../eight-birdies-snub-cube/geometry.mjs';
export {I,eps,dot,add,mul,cross,unit,apply,rotation,times};
export const depth=(Math.SQRT2-1)/(2*Math.sqrt(3));
export const axes=[[Math.SQRT2,0,1],[-Math.SQRT2,0,1],[0,Math.SQRT2,-1],[0,-Math.SQRT2,-1]].map((v,i)=>({normal:unit(v),name:'ABCD'[i]}));
const domain=['red','orange','blue','green','yellow','white'].map((color,i)=>{
 const n=[0,0,0],u=[0,0,0];n[i>>1]=(i&1)?1:-1;u[(i/2+1|0)%3]=1;
 const v=cross(n,u);
 return {color,v:[[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>mul(add(n,add(mul(u,a),mul(v,b))),.5))};
});
const stamp=v=>v.map(x=>Math.round(1e8*x)).join(',');
const points=f=>[...new Map(f.flatMap(p=>p.v).map(v=>[stamp(v),v])).values()];
export const cell=v=>axes.reduce((b,{normal},i)=>b|(Number(dot(v,normal)>depth)<<i),0);
let bodies=[domain];
for(const {normal:n} of axes){
 bodies=bodies.flatMap(f=>{
  const d=points(f).map(v=>dot(v,n)-depth);
  return Math.min(...d)<-eps&&Math.max(...d)>eps?[clip(f,n,depth),clip(f,mul(n,-1),-depth)]:[f];
 });
}
export const pieces=bodies.map(faces=>{
 const vertices=points(faces),center=mul(vertices.reduce(add,[0,0,0]),1/vertices.length);
 return {faces,center,cell:cell(center)};
});
