import {I,eps,dot,add,mul,cross,unit,apply,rotation,times} from '../curvy-copter-octahedron/geometry.mjs';
import {clip} from '../eight-birdies-snub-cube/geometry.mjs';
export {I,eps,dot,add,mul,cross,unit,apply,rotation,times};
const K=.4,A=.6,D=K/Math.sqrt(3);
export const axes=[[-1,-1,-1],[1,1,-1],[1,-1,1],[-1,1,1]].map((v,i)=>({normal:unit(v),name:'ABCD'[i]}));
const domain=[];
const faceData=[
 [0,-1,[[1,1],[-1,1],[-1,-1],[1,-1]],'red',[0,1,1,0]],
 [0,1,[[1,1],[-1,1],[-1,-1],[1,-1]],'orange',[1,0,0,1]],
 [1,-1,[[1,1],[1,-1],[-1,-1],[-1,1]],'blue',[0,1,1,0]],
 [1,1,[[1,1],[-1,1],[-1,-1],[1,-1]],'green',[0,1,1,0]],
 [2,-1,[[1,1],[1,-1],[-1,-1],[-1,1]],'yellow',[1,1,0,0]],
 [2,1,[[1,1],[-1,1],[-1,-1],[1,-1]],'white',[1,1,0,0]],
];
for(const [i,s,loop,color,shade] of faceData){
 const tip=[0,0,0];tip[i]=s*A;
 for(let j=0;j<4;j++){
  const v=[tip,...[loop[j],loop[(j+1)%4]].map(([a,b])=>{
   const q=[0,0,0];q[i]=s*K;q[(i+1)%3]=a*K;q[(i+2)%3]=b*K;return q;
  })];
  if(dot(cross(add(v[1],mul(v[0],-1)),add(v[2],mul(v[0],-1))),tip)<0)v.reverse();
  domain.push({v,color:shade[j]?color+'2':color});
 }
}
const k=p=>p.map(x=>Math.round(x*1e8)).join(',');
const set=p=>[...new Map(p.flatMap(f=>f.v).map(v=>[k(v),v])).values()];
const avg=v=>mul(v.reduce(add,[0,0,0]),1/v.length);
const planeGroup=a=>axes.map(({normal:n})=>({n,d:a}));
function split(start,cuts){
 let polys=start;
 for(const {n,d} of cuts)polys=polys.flatMap(poly=>{
  const sig=set(poly).map(v=>dot(v,n)-d);
  return Math.min(...sig)< -eps&&Math.max(...sig)>eps?[clip(poly,n,d),clip(poly,mul(n,-1),-d)]:[poly];
 });
 return polys;
}
const lower=split([domain],planeGroup(-D));
const dead=p=>p.every(f=>f.v.length>=3)&&axes.every(({normal:n})=>dot(avg(set(p)),n)>-D-eps);
const live=lower.filter(p=>!dead(p)&&axes.filter(({normal:n})=>dot(avg(set(p)),n)<-D).length>=2);
const cut=split(live,planeGroup(D));
export const posKey=v=>axes.map(({normal:n})=>{const x=dot(n,v);return x<-D?0:x>D?2:1;}).join('');
const removed=[
 [-1,1,5],[1,-1,5],[1,1,-5],[-1,-1,-5],[1,5,-1],[-1,5,1],[1,-5,1],[-1,-5,-1],
 [5,1,-1],[5,-1,1],[-5,1,1],[-5,-1,-1],
].map(v=>posKey(mul(v,.1)));
const keys=new Set(removed);
export const pieces=cut.filter(f=>f.some(p=>p.color)).map(faces=>{
 const center=avg(set(faces)),position=posKey(center);
 return {faces:keys.has(position)?faces.map(f=>({...f,color:null})):faces,center,position};
});
