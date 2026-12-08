import {I,eps,dot,sub,add,mul,cross,unit,apply,rotation,times,clip} from '../eight-birdies-snub-cube/geometry.mjs';
export {I,eps,dot,sub,add,mul,cross,unit,apply,rotation,times};
const W=.75,P=1.18,CUT=.4*W;
export const depth=W*.5;
export const ALPHA=Math.acos(1/3);
export const phases=[0,ALPHA,Math.PI-ALPHA,Math.PI,Math.PI+ALPHA,2*Math.PI-ALPHA];
const colors=['white','purple','red','green','blue','orange','yellow','gray'];
const signs=[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]];
const domain=signs.flatMap(([x,y,z],i)=>{
  const side=[[x*W,0,0],[0,y*W,0],[0,0,z*W]];
  if(x*y*z<0)side.reverse();
  const peak=[x,y,z].map(s=>s*W*P/3);
  return side.map((v,j)=>({color:colors[i],v:[v,side[(j+1)%3],peak]}));
});
export const axes=[0,1,2].flatMap(k=>[-1,1].flatMap(a=>[-1,1].map(b=>{
  const n=[0,0,0];n[(k+1)%3]=a;n[(k+2)%3]=b;return {normal:unit(n),name:n.map((s,i)=>s?'XYZ'[i]+(s<0?'−':'+'):'').join('')};
})));
const key=p=>p.map(x=>Math.round(x*1e8)).join(',');
const vertices=p=>[...new Map(p.flatMap(f=>f.v).map(v=>[key(v),v])).values()];
const average=vs=>mul(vs.reduce(add,[0,0,0]),1/vs.length);
let chunks=[domain];
for(const {normal:n} of axes)chunks=chunks.flatMap(faces=>{
  const ds=vertices(faces).map(v=>dot(v,n)-depth);
  return Math.min(...ds)<-eps&&Math.max(...ds)>eps?[clip(faces,n,depth),clip(faces,mul(n,-1),-depth)]:[faces];
});
export const unfiltered=chunks.map(faces=>{
 const vs=vertices(faces);
 return {faces,vertices:vs,center:average(vs)};
});
export const pieces=unfiltered.filter(p=>p.faces.some(f=>f.color)&&[0,1,2].every(axis=>[-1,1].every(sign=>
  p.vertices.some(v=>sign*v[axis]<CUT-eps))));
