import {I,axes as edges,phases,ALPHA,eps,dot,add,mul,cross,unit,apply,rotation,times} from '../curvy-copter-octahedron/geometry.mjs';
import {clip} from '../eight-birdies-snub-cube/geometry.mjs';
export {I,phases,ALPHA,eps,dot,add,mul,cross,unit,apply,rotation,times};
const W=.5,A=W*1.15,B=W*.1;
export const arms=A/Math.SQRT2,tips=W*2/Math.sqrt(3);
export const axes=[
 ...edges.map(a=>({...a,depth:arms,kind:'edge'})),
 ...[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>({normal:unit([x,y,z]),depth:tips,kind:'vertex',name:(x>0?'R':'L')+(y>0?'U':'D')+(z>0?'F':'B')}))))
];
const domain=[];
for(const [face,name] of ['red','orange','blue','green','yellow','white'].entries()){
  const i=face>>1,s=face%2?1:-1;
  const n=[0,0,0];n[i]=s;
  const u=[0,0,0];u[(i+1)%3]=1;
  const v=cross(n,u);
  const rim=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([j,k])=>add(mul(n,W),add(mul(u,j*W),mul(v,k*W))));
  const crown=[u,v,mul(u,-1),mul(v,-1)].map(q=>add(mul(n,A),mul(q,B)));
  domain.push({v:crown,color:name});
  for(let j=0;j<4;j++){
    const k=(j+1)%4;
    domain.push({v:[rim[j],crown[j],crown[k]],color:name},{v:[rim[j],rim[k],crown[k]],color:name});
  }
}

const key=p=>p.map(x=>Math.round(x*1e8)).join(',');
const vertices=p=>[...new Map(p.flatMap(f=>f.v).map(v=>[key(v),v])).values()];
const average=vs=>mul(vs.reduce(add,[0,0,0]),1/vs.length);
let chunks=[domain];
for(const {normal:n,depth} of axes)chunks=chunks.flatMap(faces=>{
  const ds=vertices(faces).map(v=>dot(v,n)-depth);
  return Math.min(...ds)<-eps&&Math.max(...ds)>eps?[clip(faces,n,depth),clip(faces,mul(n,-1),-depth)]:[faces];
});
export const pieces=chunks.map(faces=>{
 const vs=vertices(faces);
 return {faces,vertices:vs,center:average(vs)};
});
